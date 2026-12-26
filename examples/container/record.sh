#!/usr/bin/env bash
# 第75章の記録。examples/ で bash record.sh container を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# 本物のDockerで、rails-lab-events-<記録ごとの番号> という名前のイメージを作り、終わったら、その名前のイメージとコンテナだけを消す。
# PARTS に名前を渡すと、その部分だけを取り直して records.json に重ねる。MEASURE=1 を付けると、records.json は変えず、ビルドと停止の秒数を timing.json に残す（1回だけ測る。ビルドは1つずつ実行する）。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
run=$(openssl rand -hex 4)
image="rails-lab-events-$run"
export DOCKER_BUILDKIT=1
mysql_ip=$(docker inspect -f '{{.NetworkSettings.IPAddress}}' "$1")
clean() {
  docker ps -aq --filter "label=rails-lab-run=$run" | xargs -r docker rm -f >/dev/null
  docker image ls --format '{{.Repository}}:{{.Tag}}' "$image" | xargs -r docker rmi -f >/dev/null
  docker volume ls -q --filter "name=$image" | xargs -r docker volume rm >/dev/null
  rm -rf "$work"
}
trap clean EXIT
finish() { local pid; for pid in $(jobs -p); do wait "$pid"; done; }

# build <タグ> <Dockerfile> <ディレクトリ> [オプション…]
build() {
  local tag=$1 file=$2 dir=$3; shift 3
  docker build --progress=plain --label rails-lab=dev -t "$image:$tag" -f "$file" "$@" "$dir" >"$work/$tag.log" 2>&1 || { tail -20 "$work/$tag.log" >&2; exit 1; }
}
# start <コンテナの名前> <イメージのタグ> [docker run のオプション… --] [コマンド…]　DBは部分ごとに別のものを使う
start() {
  local name=$1 tag=$2; shift 2
  local options=(); while [[ $# -gt 0 && "$1" != -- ]]; do options+=("$1"); shift; done; shift || true
  docker run -d --name "$image-$name" --label rails-lab=dev --label "rails-lab-run=$run" -p 127.0.0.1::9292 \
    -e SECRET_KEY_BASE=dummy -e DATABASE_URL="mysql2://root:$LAB_PASSWORD@$mysql_ip:3306/${DATABASE:-none}" \
    "${options[@]}" "$image:$tag" "$@" >/dev/null
}
running() { [[ "$(docker inspect -f '{{.State.Running}}' "$image-$1")" == true ]]; }
port() { docker port "$image-$1" 9292/tcp 2>/dev/null | cut -d: -f2; }
get() { curl -s -o /dev/null -w '%{http_code}' --max-time 20 "http://127.0.0.1:$(port "$1")$2" || true; }
# ready <コンテナの名前>　/up が200を返すまで待つ。起動に失敗して止まったら、ログを表示して終わる
ready() {
  for _ in {1..300}; do
    running "$1" || { docker logs "$image-$1" 2>&1 | grep -v '^\s*from' | tail -15 >&2; exit 1; }
    [[ "$(get "$1" /up)" == 200 ]] && return; sleep 0.3
  done
  echo "$1 が起動しません" >&2; exit 1
}
database() { docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$MYSQL" mysql -h 127.0.0.1 -u root -e "CREATE DATABASE $1 CHARACTER SET utf8mb4"; }
export MYSQL=$1

# 1　コンテナの中のRubyとOS
hello() {
  jq -n --arg host "$(ruby -v | cut -d' ' -f1,2)" --arg ruby "$(docker run --rm --label rails-lab=dev ruby:3.4.13-slim ruby -v | cut -d' ' -f1,2)" \
    --arg os "$(docker run --rm --label rails-lab=dev ruby:3.4.13-slim head -1 /etc/os-release)" '{host: $host, ruby: $ruby, os: $os}' >"$work/hello.json"
}
# 2　Dockerfileの書き方と、変更したもの。変更には記録ごとに違う値を混ぜ、前の記録のキャッシュを使わないようにする
dockerfile() { case $1 in two_stages) echo "$here/app/Dockerfile" ;; *) echo "$here/variants/Dockerfile.$1" ;; esac; }
rebuild() {
  local file=$1 change=$2 dir="$work/$1-$2"
  cp -r "$here/app" "$dir"
  case $change in
    view) echo "<%# $run %>" >>"$dir/app/views/events/show.html.erb" ;;
    gem) cp "$here/changes/Gemfile" "$here/changes/Gemfile.lock" "$dir/"; echo "# $run" >>"$dir/Gemfile" ;;
  esac
  build "$file-$change" "$(dockerfile "$file")" "$dir"
  ruby "$here/steps.rb" "$work/$file-$change.log" "$(dockerfile "$file")" >"$work/$file.$change.steps"
}
cache() {
  local file change
  for file in all_first gems_first two_stages; do build "$file-base" "$(dockerfile "$file")" "$here/app"; done
  for change in none view gem; do
    for file in all_first gems_first two_stages; do
      if [[ -n "${MEASURE:-}" ]]; then rebuild "$file" "$change"; else rebuild "$file" "$change" & fi
    done
    finish
  done
  jq -n '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr(".steps")), value: .}] | from_entries' "$work"/*.steps >"$work/steps.all"
  jq 'map_values(map(del(.seconds)))' "$work/steps.all" >"$work/cache.json"
}
# 3　イメージの大きさ。10MB単位に丸める
size() {
  build all_first-base "$here/variants/Dockerfile.all_first" "$here/app"
  local tag
  for tag in all_first-base good; do docker history --no-trunc --human=false --format '{{.Size}} {{.CreatedBy}}' "$image:$tag" | ruby "$here/layers.rb" >"$work/size.$tag"; done
  jq -n --slurpfile one "$work/size.all_first-base" --slurpfile two "$work/size.good" '{one: $one[0], two: $two[0]}' >"$work/size.json"
}
# 4　docker stop の1秒前と8秒後に、処理に5秒かかるリクエストを送る。curlの終了コードは、7が接続できない、52が返答を受け取る前に切れた
request() {
  local code=0 status
  status=$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$2") || code=$?
  echo "$status $code" >"$work/$1"
}
signal() {
  local name=$1; shift
  start "$name" good -- "$@"; ready "$name"
  local container="$image-$name" url first began ended
  until [[ "$(docker logs "$container" 2>&1 | grep -c ' booted in ')" == 2 ]]; do sleep 0.2; done # 2つのワーカーの起動が終わってから始める
  url="http://127.0.0.1:$(port "$name")/events/7/roster"
  first=$(docker exec "$container" cat /proc/1/cmdline | tr '\0' ' ' | cut -c1-60 | sed 's/ *$//')
  request "$name.before" "$url" &
  sleep 1
  (sleep 8; request "$name.after" "$url") &
  began=$(date +%s%N); docker stop "$container" >/dev/null; ended=$(date +%s%N); wait
  jq -n --arg first "$first" --arg before "$(cat "$work/$name.before")" --arg after "$(cat "$work/$name.after")" \
    --argjson code "$(docker inspect -f '{{.State.ExitCode}}' "$container")" '{first: $first, before: $before, after: $after, code: $code}' >"$work/$name.signal"
  echo "$(((ended - began) / 100000000))" >"$work/$name.tenths"
}
signals() {
  local puma="bundle exec puma -C config/puma.rb"
  signal script bin/start &
  signal script_exec bin/start_exec &
  signal exec_form $puma &
  signal shell_form /bin/sh -c "$puma" &
  finish
  jq -n '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr(".signal")), value: .}] | from_entries' "$work"/*.signal >"$work/signals.json"
}
# 5　ログ、アップロードしたファイル、ユーザー、待ち受けるアドレス
web() {
  export DATABASE=web; database web
  docker run --rm --label rails-lab=dev -e SECRET_KEY_BASE=dummy -e DATABASE_URL="mysql2://root:$LAB_PASSWORD@$mysql_ip:3306/web" "$image:good" \
    bin/rails runner 'ActiveRecord::MigrationContext.new("db/migrate").migrate; Event.create!(id: 7, title: "夜の天体観測会")' >/dev/null
  start file good -v "$here/changes/production_file_log.rb:/app/config/environments/production.rb:ro" &
  start stdout good &
  start upload good &
  start volume good -v "$image-photos:/app/storage" &
  start root good --user 0 &
  start local good -- bundle exec puma -C - -b tcp://127.0.0.1:9292 &
  finish
  local name; for name in file stdout upload volume root; do ready "$name" & done; finish
  get file /events/7 >/dev/null; get stdout /events/7 >/dev/null
  printf '\x89PNG' >"$work/photo.png"
  for name in upload volume; do
    curl -s -o /dev/null -w '%{http_code}' -F "photo=@$work/photo.png" "http://127.0.0.1:$(port "$name")/events/7/photo" >"$work/$name.created"
    get "$name" /events/7/photo >"$work/$name.before"
  done
  # /events/7 のリクエストの行だけを取り出し、リクエストID、時刻、かかった時間を除く
  lines() {
    local all id; all=$(cat); id=$(grep 'Started GET "/events/7"' <<<"$all" | grep -oE '[0-9a-f-]{36}' | head -1 || true)
    { grep -F "[${id:-none}]" <<<"$all" || true; } | sed -E 's/^\[[0-9a-f-]+\] +//; s/ for .*//; s/ in [0-9]+ms.*//; s/ \(Duration.*//' | jq -Rs 'split("\n") | map(select(. != ""))'
  }
  local file_logs in_file stdout_logs
  file_logs=$(docker logs "$image-file" 2>&1 | lines); stdout_logs=$(docker logs "$image-stdout" 2>&1 | lines)
  in_file=$(docker exec "$image-file" cat log/production.log | lines)
  # 新しいコンテナに入れ替える。volume2 は同じサーバー、volume3 は別のサーバー（ボリュームが空）の代わり
  docker rm -f "$image-file" "$image-upload" "$image-volume" >/dev/null
  start file2 good -v "$here/changes/production_file_log.rb:/app/config/environments/production.rb:ro" &
  start upload2 good &
  start volume2 good -v "$image-photos:/app/storage" &
  start volume3 good -v "$image-other:/app/storage" &
  finish
  for name in file2 upload2 volume2 volume3; do ready "$name" & done; finish
  who() { docker exec "$image-$1" sh -c 'id -un; touch config/x 2>/dev/null && echo written || echo denied; touch /usr/local/bin/x 2>/dev/null && echo written || echo denied' | jq -Rs 'split("\n") | {user: .[0], app: .[1], system: .[2]}'; }
  jq -n --argjson file_logs "$file_logs" --argjson stdout_logs "$stdout_logs" --argjson in_file "$in_file" \
    --argjson after "$(docker exec "$image-file2" cat log/production.log | lines)" \
    --arg up "$(cat "$work/upload.created") $(cat "$work/upload.before") $(get upload2 /events/7/photo)" \
    --arg vol "$(cat "$work/volume.created") $(cat "$work/volume.before") $(get volume2 /events/7/photo) $(get volume3 /events/7/photo)" \
    --argjson root "$(who root)" --argjson rails "$(who stdout)" --arg local "$(get local /up)" --arg all "$(get stdout /up)" \
    '{logs: {file: {docker_logs: $file_logs, in_file: $in_file, after_replace: $after}, stdout: {docker_logs: $stdout_logs}},
      photo: {upload: ($up | split(" ")), volume: ($vol | split(" "))}, user: {root: $root, rails: $rails}, bind: {local: $local, all: $all}}' >"$work/web.json"
}
# 6　イメージに残る値。トークンもファイルの中身も、この記録のために作った架空の値
secrets() {
  local token="dummy-token-5f2c"
  cp -r "$here/token" "$work/token"; echo "$token" >"$work/token.txt"; echo "$token" >"$work/token/master.key"
  build arg "$work/token/Dockerfile.arg" "$work/token" --build-arg GEM_TOKEN="$token" &
  build secret "$work/token/Dockerfile.secret" "$work/token" --secret "id=gem_token,src=$work/token.txt" &
  build removed "$work/token/Dockerfile.removed" "$work/token" &
  finish
  history_of() { docker history --no-trunc --format '{{.CreatedBy}}' "$image:$1" | grep 'bundle install' | tr -s ' '; }
  mkdir "$work/saved"; docker save "$image:removed" | tar -x -C "$work/saved"
  local layers=0 layer; for layer in $(find "$work/saved" -name layer.tar); do tar -tf "$layer" | grep -qx 'app/master.key' && tar -xOf "$layer" app/master.key | grep -q "$token" && layers=$((layers + 1)); done
  jq -n --arg arg "$(history_of arg)" --arg secret "$(history_of secret)" --argjson layers "$layers" \
    --argjson files "$(docker run --rm --label rails-lab=dev "$image:removed" ls /app | jq -Rs 'split("\n") | map(select(. != ""))')" \
    '{arg: $arg, secret: $secret, removed: {files: $files, layers_with_key: $layers}}' >"$work/secrets.json"
}
# 7　3つのコンテナを同時に起動する。時間のかかるマイグレーションを、起動のたびに実行するか、先に1回だけ実行するか
migrate() {
  local way=$1 name; shift
  export DATABASE="migrate_$way"; database "$DATABASE"
  local slow=(-v "$here/changes/slow_migration.rb:/app/db/migrate/20260702000000_add_place_to_events.rb:ro")
  if [[ $way == once ]]; then
    docker run --rm --label rails-lab=dev -e SECRET_KEY_BASE=dummy -e DATABASE_URL="mysql2://root:$LAB_PASSWORD@$mysql_ip:3306/$DATABASE" "${slow[@]}" "$image:good" bin/rails db:migrate >"$work/once.log" 2>&1
  fi
  for name in a b c; do start "$way-$name" good "${slow[@]}" -- "$@" & done; finish
  for name in a b c; do
    (
      for _ in {1..300}; do
        { ! running "$way-$name" || [[ "$(get "$way-$name" /ready)" == 200 ]]; } && break; sleep 0.3
      done
      docker logs "$image-$way-$name" >"$work/$way-$name.log" 2>&1
      jq -n --arg ready "$(running "$way-$name" && get "$way-$name" /ready)" --argjson code "$(docker inspect -f '{{.State.ExitCode}}' "$image-$way-$name")" \
        --arg error "$(grep -oE '^Cannot run migrations because .*' "$work/$way-$name.log" | head -1)" '{ready: $ready, code: $code, error: $error}' >"$work/$way-$name.state"
    ) &
  done
  finish
  jq -s 'sort_by(.code)' "$work/$way"-?.state >"$work/migrate_$way.json"
}

if [[ "${PARTS:-all}" != cache ]]; then build good "$here/app/Dockerfile" "$here/app"; fi
# - は、先に始めた部分が終わるのを待つ印。ビルドとPumaの起動を同時に行うと、起動が遅くなり、止まるまでの時間も変わる
all="hello cache size secrets - web migrate_each migrate_once - signals"
for part in ${PARTS:-$all}; do
  case $part in
    -) finish ;;
    migrate_each) migrate each bin/start_migrate & ;;
    migrate_once) migrate once bin/start_exec & ;;
    *) "$part" & ;;
  esac
done
finish
# merge <ファイル>　標準入力の記録を、今あるファイルに重ねる
merge() { local new; new=$(cat); { cat "$1" 2>/dev/null || echo '{}'; } | jq -S --argjson new "$new" '. * $new' >"$work/merged"; cp "$work/merged" "$1"; }
if [[ -n "${MEASURE:-}" ]]; then
  if [[ -f "$work/steps.all" ]]; then jq '{builds: map_values(map(.seconds | round))}' "$work/steps.all" | merge "$here/timing.json"; fi
  for f in $(find "$work" -name '*.tenths'); do jq --arg name "$(basename "$f" .tenths)" '{stops: {($name): (. / 10)}}' "$f" | merge "$here/timing.json"; done
else
  if [[ -z "${PARTS:-}" ]]; then rm -f "$here/records.json"; fi
  jq -n '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr(".json")), value: .}] | from_entries' "$work"/*.json | merge "$here/records.json"
fi
exit 0
