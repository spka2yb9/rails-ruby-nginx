#!/usr/bin/env bash
# 第76章の記録。examples/ で bash record.sh infra を実行する。
# AWSには接続しない。AWSのAPIの代わりをする Moto を場面ごとに1つ起動し、terraform を実行する。
# サーバーの中の設定は、nginx のコンテナ3つを app01〜app03 の代わりにして記録する。
# PARTS に名前を渡すと、その部分だけを取り直して records.json に重ねる。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
run=$(openssl rand -hex 4)
clean() { docker ps -aq --filter "label=rails-lab-run=$run" | xargs -r docker rm -f >/dev/null; rm -rf "$work"; }
trap clean EXIT
finish() { local pid; for pid in $(jobs -p); do wait "$pid"; done; }
export CHECKPOINT_DISABLE=1 TF_IN_AUTOMATION=1 TF_INPUT=0 TF_CLI_ARGS=-no-color
export TF_PLUGIN_CACHE_DIR=${TF_PLUGIN_CACHE_DIR:-$HOME/.terraform.d/plugin-cache}; mkdir -p "$TF_PLUGIN_CACHE_DIR"
export AWS_ACCESS_KEY_ID=dummy AWS_SECRET_ACCESS_KEY=dummy AWS_REGION=ap-northeast-1 AWS_EC2_METADATA_DISABLED=true AWS_PAGER=
# このマシンのAWSの設定と認証情報を読み込まない
export AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_DEFAULT_OUTPUT=json
export TF_VAR_db_password=dummy-password-8d1e

# world <名前> <コードのディレクトリ>　Motoを起動し、コードをコピーして、そのディレクトリに移る
world() {
  local id
  id=$(docker run -d --label rails-lab=dev --label "rails-lab-run=$run" -p 127.0.0.1::5000 motoserver/moto:latest)
  AWS_ENDPOINT_URL="http://127.0.0.1:$(docker port "$id" 5000/tcp | cut -d: -f2)"; export AWS_ENDPOINT_URL
  for _ in {1..100}; do curl -s -o /dev/null "$AWS_ENDPOINT_URL/moto-api/" && break; sleep 0.3; done
  cp -r "$here/$2" "$work/$1"; cp -r "$work/init/.terraform" "$work/init/.terraform.lock.hcl" "$work/$1/"; cd "$work/$1"
}
# plan <記録の名前> [オプション…]　終了コードは、0が差なし、2が差あり、1が失敗
plan() {
  local name=$1 code=0; shift
  terraform plan -detailed-exitcode -out=plan.bin "$@" >"$work/$name.txt" 2>&1 || code=$?
  if [[ $code != 1 ]]; then terraform show -json plan.bin >"$work/$name.show"; fi
  ruby "$here/summary.rb" "$work/$name.txt" "$code" $([[ $code == 1 ]] || echo "$work/$name.show") >"$work/$name.plan"
}
apply() { terraform apply -auto-approve "$@" >apply.txt 2>&1 || { tail -30 apply.txt >&2; exit 1; }; }
servers() { sed -i "s/app_servers = .*/app_servers = [$1]/" app.tf; }
three='"app01", "app02", "app03"'
# インスタンスの名前とID
ids() { aws ec2 describe-instances --filters Name=instance-state-name,Values=running --output json | jq -c '[.Reservations[].Instances[] | {key: (.Tags[] | select(.Key == "Name").Value), value: .InstanceId}] | sort_by(.key) | from_entries'; }
# 同じIDのままなら same、変わったら new
compare() { jq -cn --argjson a "$1" --argjson b "$2" '$b | with_entries(.key as $k | .value = (if $a[$k] == .value then "same" else "new" end))'; }

# least <止める行> <動き始める行>　標準入力の行を順に読み、3台のうち動いているサーバーが最も少ないときの台数を出す
least() { awk -v down="$1" -v up="$2" 'BEGIN {n = 3; m = 3} $0 ~ down {n--} $0 ~ up {n++} n < m {m = n} END {print m}'; }

# 1　最初の作成、もう一度のplan、app03の追加、サーバーの大きさの変更
grow() {
  world grow tf
  plan first; apply; plan again
  local one two; one=$(ids)
  servers "$three"; plan add; apply; two=$(ids); compare "$one" "$two" >"$work/add.after"
  sed -i 's/t3.medium/t3.large/' app.tf; plan resize
  TF_LOG_PROVIDER=DEBUG TF_LOG_PATH="$work/resize.log" apply
  jq -cn --argjson servers "$(compare "$two" "$(ids)")" --argjson least "$(grep -oE 'Action=(Stop|Start)Instances' "$work/resize.log" | least Stop Start)" '{servers: $servers, least: $least}' >"$work/resize.after"
}
# 2　OSのイメージの変更、リソースの名前の変更
replace() {
  world replace tf; servers "$three"; apply
  local one; one=$(ids)
  sed -i 's/resource "aws_instance" "app"/resource "aws_instance" "web"/; s/aws_instance.app\[/aws_instance.web[/' app.tf; plan rename
  cat "$here/changes/moved.tf" >>app.tf; plan moved
  cp "$here/tf/app.tf" app.tf; servers "$three"; sed -i 's/ami-0abcdef1234567890/ami-0fedcba9876543210/' app.tf; plan ami
  apply
  jq -cn --argjson servers "$(compare "$one" "$(ids)")" --argjson least "$(grep '^aws_instance' apply.txt | least Destroying 'Creation complete')" '{servers: $servers, least: $least}' >"$work/ami.after"
}
# 3　DBの暗号化と、削除を防ぐ設定。DBは作成に1分以上かかる
db() {
  world db db; apply
  grep -E '^ +"(username|password|password_wo)":' terraform.tfstate | sed 's/^ *//; s/,$//' | jq -Rs 'split("\n")[:-1]' >"$work/state_plain.lines"
  sed -i 's/^  allocated_storage .*/&\n  storage_encrypted = true/' db.tf; plan encrypt
  sed -i 's/^  storage_encrypted = true/&\n  lifecycle {\n    prevent_destroy = true\n  }/' db.tf; plan prevent
}
# 4　DBのパスワードを state に残さない書き方
write_only() {
  world write_only db; cp "$here/changes/db_write_only.tf" db.tf; apply
  grep -E '^ +"(username|password|password_wo)":' terraform.tfstate | sed 's/^ *//; s/,$//' | jq -Rs 'split("\n")[:-1]' >"$work/state_write_only.lines"
}
# 5　直接変更した設定
drift() {
  world drift tf; servers "$three"; apply
  terraform state list | jq -Rs 'split("\n")[:-1]' >"$work/state_list.lines"
  terraform state show 'aws_instance.app["app01"]' | grep -E '^ +(id|ami|instance_type) +=' | sed -E 's/"i-[0-9a-f]{17}"/"i-00000000000000001"/' | jq -Rs 'split("\n")[:-1]' >"$work/state_show.lines"
  local group rule server; group=$(terraform state show aws_security_group.app | awk '$1 == "id" {gsub(/"/, "", $3); print $3}')
  rule=$(aws ec2 describe-security-group-rules --filters "Name=group-id,Values=$group" | jq -r '.SecurityGroupRules[] | select(.IsEgress | not).SecurityGroupRuleId')
  open() { aws ec2 modify-security-group-rules --group-id "$group" --security-group-rules "SecurityGroupRuleId=$rule,SecurityGroupRule={IpProtocol=tcp,FromPort=80,ToPort=80,CidrIpv4=$1,Description=from load balancer}" >/dev/null; }
  open 0.0.0.0/0; plan rule_changed; open 10.0.0.0/24
  aws ec2 authorize-security-group-ingress --group-id "$group" --ip-permissions 'IpProtocol=tcp,FromPort=22,ToPort=22,IpRanges=[{CidrIp=203.0.113.10/32,Description=temporary}]' >/dev/null
  plan rule_added
  aws ec2 describe-security-group-rules --filters "Name=group-id,Values=$group" | jq -c '[.SecurityGroupRules[] | select(.IsEgress | not) | {port: .FromPort, from: .CidrIpv4, description: .Description}] | sort_by(.port)' >"$work/rules.list"
  server=$(ids | jq -r .app02); aws ec2 modify-instance-attribute --instance-id "$server" --instance-type Value=t3.xlarge; plan resized
  aws ec2 modify-instance-attribute --instance-id "$server" --instance-type Value=t3.medium
  mv terraform.tfstate lost.tfstate; plan state_lost
}
# 6　2人が同時に実行したときのロック。1人目は apply の確認を待っている
lock() {
  world lock tf
  aws s3api create-bucket --bucket events-terraform --create-bucket-configuration LocationConstraint=ap-northeast-1 >/dev/null
  cp "$here/changes/backend.tf" .; terraform init -reconfigure >init.txt 2>&1 || { tail -20 init.txt >&2; exit 1; }
  mkfifo answer; (sleep 45 >answer) & local holder=$!
  TF_INPUT=1 terraform apply <answer >first.txt 2>&1 & local first=$!
  until grep -qs 'Enter a value' first.txt; do kill -0 "$first"; sleep 0.3; done
  local code=0; terraform plan >second.txt 2>&1 || code=$?
  # 見出しと、ロックを取得した人の情報だけを残す。実行した人の名前、番号、日時は、教材の値に置き換える
  sed -E 's/^│ ?//' second.txt | grep -E '^(Error: |Lock Info:|  (ID|Path|Operation|Who|Version|Created): )' |
    sed -E 's/(ID: +)[0-9a-f-]{36}/\100000000-0000-0000-0000-000000000001/; s/(Who: +).*/\1taro@pc-1/; s/(Created: +).*/\12027-07-05 01:20:00 +0000 UTC/' |
    jq -Rs --argjson code "$code" '{code: $code, text: rtrimstr("\n")}' >"$work/lock.result"
  kill "$holder" 2>/dev/null || true; wait "$first" || true
}
# 7　手作業で作ったセキュリティグループを取り込む
import_group() {
  world import tf; apply
  local vpc group; vpc=$(terraform state show aws_vpc.main | awk '$1 == "id" {gsub(/"/, "", $3); print $3}')
  group=$(aws ec2 create-security-group --group-name events-db --description "DB (made by hand)" --vpc-id "$vpc" | jq -r .GroupId)
  sed "s/SG_ID/$group/" "$here/changes/import.tf" >import.tf
  plan import_guess
  sed -i 's/description = .*/description = "DB (made by hand)"/' import.tf; plan import_same
  sed "s/SG_ID/$group/" "$here/changes/import.tf" | sed '/^resource/,$d' >import.tf; plan import_generate -generate-config-out=generated.tf
  sed -E 's/(vpc|sg)-[0-9a-f]{17}/\1-00000000000000001/' generated.tf | jq -Rs 'split("\n")[:-1]' >"$work/generated.lines"
}

# 8　アクセスが増えて台数が増え、デプロイで新しいタスク定義に変わったECSのサービス
outside() {
  world outside tf; sed '/^  lifecycle {/,/^  }/d' "$here/changes/ecs.tf" >ecs.tf; apply
  aws ecs register-task-definition --family events --container-definitions '[{"name":"app","image":"events:2","memory":512,"essential":true}]' >/dev/null
  # AWSはタスク定義をARNで返す。Motoは渡した値をそのまま返すので、ARNで渡す
  aws ecs update-service --cluster events --service events --desired-count 4 --task-definition arn:aws:ecs:ap-northeast-1:123456789012:task-definition/events:2 >/dev/null
  plan scaled
  cp "$here/changes/ecs.tf" ecs.tf; plan ignored
}

# 9　app03の作り方ごとに、2MBの名簿と、名前を含む申し込みを3台に送る
node() { # node <組> <名前> <設定ファイル>
  local name="rails-lab-infra-$run-$1-$2"
  docker create --name "$name" --label rails-lab=dev --label "rails-lab-run=$run" nginx:1.30.6 \
    sh -c 'rm -f /etc/nginx/conf.d/default.conf; exec nginx -g "daemon off;"' >/dev/null
  docker cp "$here/nginx/puma.conf" "$name:/etc/nginx/conf.d/puma.conf"; docker cp "$here/nginx/$3" "$name:/etc/nginx/conf.d/events.conf"
  docker start "$name" >/dev/null
}
address() { docker inspect -f '{{.NetworkSettings.IPAddress}}' "rails-lab-infra-$run-$1"; }
# balance <組>　3台に1件ずつ順番に転送するロードバランサーの代わり。転送先は X-App ヘッダーで分かる
balance() {
  local name="rails-lab-infra-$run-$1-lb" conf="$work/lb.$1.conf" server
  { echo 'worker_processes 1; events {} http { upstream app {'
    for server in app01 app02 app03; do echo "server $(address "$1-$server"):80;"; done
    echo '} client_max_body_size 20m; server { listen 80; location / { proxy_pass http://app; add_header X-App $upstream_addr always; } } }'; } >"$conf"
  docker run -d --name "$name" --label rails-lab=dev --label "rails-lab-run=$run" -p 127.0.0.1::80 -v "$conf:/etc/nginx/nginx.conf:ro" nginx:1.30.6 >/dev/null
  site="http://127.0.0.1:$(docker port "$name" 80/tcp | cut -d: -f2)"
  for _ in {1..50}; do curl -s -o /dev/null "$site/" && break; sleep 0.2; done
}
# upload <サイズ>　「転送先のアドレス　ステータスコード」を1行ずつ出す
upload() { head -c "$1" /dev/zero | curl -s -o /dev/null -w '%header{x-app} %{http_code}\n' -H 'Content-Type: text/csv' --data-binary @- "$site/events/7/rosters"; }
by_hand() {
  local way server site n
  for way in runbook copy file; do
    node "$way" app01 "$([[ $way == file ]] && echo events.conf || echo app01.conf)"; node "$way" app02 "$([[ $way == file ]] && echo events.conf || echo app02.conf)"
    case $way in runbook) node "$way" app03 runbook.conf ;; copy) node "$way" app03 app01.conf ;; file) node "$way" app03 events.conf ;; esac
    balance "$way"
    for n in 1 2 3 4 5 6; do upload 2000000; done >"$work/$way.uploads"
    for n in 1 2 3; do curl -s -o /dev/null --data 'name=伊藤&email=ito@example.com' "$site/events/7/reservations"; done
    for server in app01 app02 app03; do
      jq -cn --arg server "$server" --argjson status "$(grep -F "$(address "$way-$server"):80 " "$work/$way.uploads" | cut -d' ' -f2 | jq -Rs 'split("\n")[:-1]')" \
        --argjson logged "$(docker exec "rails-lab-infra-$run-$way-$server" sh -c 'cat /var/log/nginx/debug.log 2>/dev/null | grep -c ito@example.com || true')" \
        '{server: $server, uploads: $status, logged: $logged}'
    done | jq -cs . >"$work/$way.servers"
  done
}
# 10　設定ファイルを3台に配布する。実行する前と後に、2MBと12MBの名簿を各サーバーに直接送る
sizes() {
  local server size
  for server in app01 app02 app03; do
    for size in 2000000 12000000; do
      docker exec "rails-lab-infra-$run-dist-$server" sh -c "head -c $size /dev/zero | curl -s -o /dev/null -w '%{http_code}\n' -H 'Content-Type: text/csv' --data-binary @- http://127.0.0.1/events/7/rosters"
    done | jq -Rcs --arg server "$server" '{key: $server, value: split("\n")[:-1]}'
  done | jq -cs from_entries
}
scene() { # scene <名前> <設定ファイル>
  local before; before=$(sizes)
  CONTAINER="rails-lab-infra-$run-dist" ruby "$here/nginx/apply.rb" "$here/nginx/$2" >"$work/$1.out"
  sleep 1
  jq -Rcs --argjson before "$before" --argjson after "$(sizes)" '{before: $before, after: $after, output: split("\n")[:-1]}' "$work/$1.out" >"$work/$1.scene"
}
distribute() {
  node dist app01 app01.conf; node dist app02 app02.conf; node dist app03 runbook.conf; sleep 1
  scene first_time events.conf; scene second_time events.conf
  docker exec "rails-lab-infra-$run-dist-app02" sh -c 'sed -i "s/10m;/100m;/" /etc/nginx/conf.d/events.conf; nginx -s reload'; sleep 1
  scene direct_edit events.conf; scene typo events_typo.conf
  docker cp "$here/nginx/events_typo.conf" "rails-lab-infra-$run-dist-app03:/etc/nginx/conf.d/events.conf"
  { docker exec "rails-lab-infra-$run-dist-app03" nginx -t 2>&1 || true; } | sed -E 's/^[0-9/]+ [0-9:]+ //; s/ [0-9]+#[0-9]+://' | jq -Rs 'split("\n")[:-1]' >"$work/typo.lines"
}

mkdir "$work/init"; cp "$here/tf/versions.tf" "$here/tf/.terraform.lock.hcl" "$work/init/" 2>/dev/null || cp "$here/tf/versions.tf" "$work/init/"
(cd "$work/init" && terraform init >init.txt 2>&1) || { tail -20 "$work/init/init.txt" >&2; exit 1; }
# - は、先に始めた部分が終わるのを待つ印。terraform を同時に実行する数を4つまでにする
parts="db write_only grow drift by_hand - replace lock import_group distribute - outside"
for part in ${PARTS:-$parts}; do
  if [[ $part == - ]]; then finish; else "$part" & fi
done
finish
# kind <拡張子>　ファイルの名前を見出しにして、1つのオブジェクトにまとめる
kind() { jq -n --arg end ".$1" '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr($end)), value: .}] | sort_by(.key) | from_entries' $(find "$work" -maxdepth 1 -name "*.$1") /dev/null; }
jq -n --argjson plans "$(kind plan)" --argjson after "$(kind after)" --argjson texts "$(kind lines)" --argjson by_hand "$(kind servers)" --argjson distribute "$(kind scene)" \
  --argjson rules "$(cat "$work/rules.list" 2>/dev/null || echo null)" --argjson lock "$(cat "$work/lock.result" 2>/dev/null || echo null)" \
  '{plans: $plans, after: $after, texts: $texts, by_hand: $by_hand, distribute: $distribute, rules: $rules, lock: $lock} | with_entries(select(.value != null))' >"$work/new"
{ if [[ -n "${PARTS:-}" ]]; then cat "$here/records.json" 2>/dev/null || true; fi; cat "$work/new"; } | jq -s -S 'reduce .[] as $part ({}; . * $part)' >"$work/all"
cp "$work/all" "$here/records.json"
exit 0
