#!/usr/bin/env bash
# スレッドが1本のPumaに、1秒かかる集計と募集ページを続けて送り、募集ページがPumaの中で待った時間を記録する。
#   bash queue_time/record.sh（MySQLは使わない）
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。queue_time/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
if [[ -z "${work:-}" ]]; then
  work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
  prepare_nginx
  export work; unshare -Urn bash "$here/record.sh"
  cp "$work/result.json" "$here/records.json"; cat "$here/records.json"
  exit
fi
trap 'stop_nginx; stop_puma' EXIT
ip link set lo up
cd "$work"; cp "$here/nginx.conf" nginx.conf
export RAILS_LOG_FILE="$work/rails.log"
start_puma puma.log -t 1:1 -b tcp://127.0.0.1:9292 "$here/config.ru"
start_nginx
get() { curl -q --noproxy '*' --max-time 10 -sS -o /dev/null "http://127.0.0.1:8080$1"; }
get /events/12; : > rails.log; : > logs/access.log
get /report & report=$!
sleep 0.1; get /events/12; wait $report
ruby -rjson -e '
  log = File.read("rails.log")
  page = log[/GET "\/events\/12".*/m]
  puts JSON.pretty_generate(
    lines: page.lines(chomp: true).grep(/Queued|Completed/).map { it.sub(/\A\[[^\]]+\] /, "") },
    nginx: File.readlines("logs/access.log", chomp: true).grep(/events/)
  )' > result.json
