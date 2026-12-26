#!/usr/bin/env bash
# record.sh forward から呼び出す。このスクリプト専用のネットワークを作り、教材用のIPアドレスで動かす。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。forward/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
if [[ -z "${work:-}" ]]; then
  work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
  cd "$work"; prepare_nginx; make_certificate events.example.com
  export work; unshare -Urn bash "$here/record.sh"
  cp result.json "$here/records.json"; cat result.json
  exit
fi
trap 'stop_nginx; stop_puma' EXIT
ip link set lo up
for address in 203.0.113.10 203.0.113.80 10.0.1.11 10.0.1.12 10.0.0.20; do ip addr add "$address/32" dev lo; done
cd "$work"; mkdir -p conf.d app01 public/assets
cp "$here/base.conf" nginx.conf
echo 'body { color: navy; }' > public/assets/app.css
get() { curl -q --noproxy '*' --max-time 10 -sS -D head -o body -w '%{http_code}' "$@"; }
header() { sed -n "s/^$1: \(.*\)\r$/\1/Ip" head; }
start_puma puma.log -b tcp://127.0.0.1:9292 "$here/config.ru"

# 1　リクエストごとに、選ばれた location を調べる。
: > location.tsv
for keep in no yes try; do
  case $keep in
    no) sed '/#region keep/,/#endregion/d' "$here/location.conf" > conf.d/events.conf ;;
    yes) cp "$here/location.conf" conf.d/events.conf ;;
    try) { sed -n '/#region default/,/#endregion/p' "$here/location.conf"; cat "$here/try_files.conf"; } > conf.d/events.conf ;;
  esac
  start_nginx
  for host in events.example.com old.example.com; do
    for path in /events/12 /events/12/photo.png /assets/app.css /up /assets/old.css; do
      code=$(get -H "Host: $host" "http://10.0.1.11$path")
      printf '%s\t%s\t%s\t%s\t%s\n' "$keep" "$host" "$path" "$code" "$(header X-Location)" >> location.tsv
    done
  done
  stop_nginx
done

# 2　proxy_pass の書き方と、Railsが受け取ったパス
: > rewrite.tsv
while read -r location target; do
  sed "s#LOCATION#$location#; s#TARGET#$target#" "$here/rewrite.conf" > conf.d/events.conf
  start_nginx
  code=$(get -H 'Host: events.example.com' 'http://10.0.1.11/api/v1/events/12?page=2')
  printf '%s\t%s\t%s\t%s\n' "$location" "$target" "$code" "$(tail -1 rails.paths)" >> rewrite.tsv
  stop_nginx
done <<'LIST'
/api/ http://puma
/api/ http://puma/
/api/ http://puma/api/
/api http://puma/
LIST
stop_puma

# 3　2つの転送先に、リクエストを6件送る。none では、どちらのPumaも起動しない。
cp "$here/upstream.conf" conf.d/events.conf
for alive in both one none; do
  binds=(-b tcp://10.0.1.11:9292); [[ $alive != both ]] || binds+=(-b tcp://10.0.1.12:9292)
  [[ $alive == none ]] || PUMA_READY=http://10.0.1.11:9292/up start_puma puma.log "${binds[@]}" "$here/config.ru"
  start_nginx
  : > logs/turn.log; : > logs/error.log
  for _ in {1..6}; do get -H 'Host: events.example.com' http://10.0.1.11/events/12 >/dev/null; done
  stop_nginx; stop_puma; mv logs/turn.log "turn.$alive"; cp logs/error.log "error.$alive"
done

# 4　転送するヘッダーと、信頼する接続元
start_puma puma.log -b tcp://127.0.0.1:9292 "$here/config.ru"
cp "$here/headers.conf" conf.d/events.conf
: > headers.jsonl
fake=(-H 'X-Forwarded-For: 198.51.100.7')
for setting in none same trust anyone; do
  rm -f app01/*; cp "$here/app01/$setting.conf" app01/
  start_nginx; : > logs/who.log
  front=(--cacert cert.pem --interface 203.0.113.10 --resolve events.example.com:443:203.0.113.80)
  for way in usual fake direct; do
    case $way in
      usual) get "${front[@]}" -X POST https://events.example.com/events/12/reservations >/dev/null ;;
      fake) get "${front[@]}" "${fake[@]}" -X POST https://events.example.com/events/12/reservations >/dev/null ;;
      direct) get --interface 203.0.113.10 "${fake[@]}" -H 'Host: events.example.com' -X POST http://10.0.1.11/events/12/reservations >/dev/null ;;
    esac
    printf '{"setting":"%s","way":"%s","to":"%s","nginx":"%s","rails":%s}\n' "$setting" "$way" "$(header Location)" "$(tail -1 logs/who.log)" "$(cat body)" >> headers.jsonl
  done
  stop_nginx
done

# 5　設定を変更し、チェックしてリロードするまで。9292番ポートはv1、9293番ポートはv2のPuma。
RELEASE=v2 bundle exec puma -b tcp://127.0.0.1:9293 "$here/config.ru" > puma2.log 2>&1 & second=$!
for _ in {1..80}; do [[ -n "$(ss -Hltn 'sport = :9293')" ]] && break; sleep 0.2; done
visit() { get -H 'Host: events.example.com' "http://10.0.1.11/events/12${1:-}" > code; echo "$(cat code) $(header X-Events-Release)" | sed 's/ $//'; }
: > reload.jsonl
note() { jq -cn --arg case "$1" --arg cmd "$2" --arg out "$3" --arg code "$4" '{case:$case,cmd:$cmd,out:$out,code:$code}' >> reload.jsonl; }
step() { local out code=0; out=$("${@:3}" 2>&1) || code=$?; note "$1" "$2" "$out" "$code"; }
workers() { ps --ppid "$nginx_pid" -o pid=,args=; }
for edit in right port colon name; do
  cp "$here/reload.conf" conf.d/events.conf; start_nginx; : > logs/error.log
  case $edit in
    right) sed -i 's/9292/9293/' conf.d/events.conf ;;
    port) sed -i 's/9292/9294/' conf.d/events.conf ;;
    colon) sed -i 's/9292;/9293/' conf.d/events.conf ;;
    name) sed -i 's/9292/9293/; s#http://puma;#http://pume;#' conf.d/events.conf ;;
  esac
  step $edit file sed -n 2p conf.d/events.conf
  step $edit visit visit
  step $edit 'nginx -t' nginx -t
  step $edit visit visit
  step $edit ps workers
  if [[ $edit == right ]]; then
    curl -q --noproxy '*' -s -o /dev/null -D slow.head -H 'Host: events.example.com' 'http://10.0.1.11/events/12?wait=1.2' & slow=$!
    sleep 0.3
  fi
  step $edit 'nginx -s reload' nginx -s reload
  sleep 0.3
  step $edit ps workers
  step $edit visit visit
  if [[ $edit == right ]]; then
    wait $slow; step $edit slow sed -n 's/^X-Events-Release: \(.*\)\r$/\1/Ip' slow.head
    sleep 0.3; step $edit ps workers
  fi
  step $edit 'nginx -T' bash -c "'$work/bin/ld-linux-x86-64.so.2' --library-path '$work/bin' '$work/bin/nginx' -p '$work/' -c '$work/nginx.conf' -e '$work/logs/error.log' -T 2>/dev/null | grep -nE 'configuration file|server 127'"
  step $edit error cat logs/error.log
  stop_nginx
done
kill "$second"; wait "$second" || true
ruby -rjson "$here/collect.rb" "$work" > result.json || { head -c 3000 headers.jsonl; exit 1; }
