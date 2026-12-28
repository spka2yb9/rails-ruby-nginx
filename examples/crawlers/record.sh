#!/usr/bin/env bash
# 第84章の「クローラーの大量アクセス」。bash crawlers/record.sh で実行する。MySQLとPumaは使わない。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。crawlers/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
if [[ -z "${work:-}" ]]; then
  work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
  prepare_nginx
  export work; unshare -Urnm bash "$here/record.sh"
  cp "$work/result.json" "$here/records.json"
  exit
fi
trap stop_nginx EXIT
ip link set lo up; cd "$work"
sed 's/listen 80;/listen 127.0.0.1:8083;/' "$here/nginx.conf" > nginx.conf
start_nginx
port=8080
for way in none address forbidden crawler; do
  ruby "$here/send.rb" "$port" > "$way.json"; port=$((port + 1))
done
stop_nginx
ruby "$here/write.rb" | gzip > alb-0900.log.gz
run() { sed -n "/#region $1/,/#endregion/p" "$here/count.sh" | bash; }
jq -n --arg total "$(zcat alb-0900.log.gz | wc -l)" --arg agents "$(run agents)" --arg weeks "$(run weeks)" --arg last "$(run last_week)" --arg sources "$(run sources)" \
  --slurpfile none none.json --slurpfile address address.json --slurpfile forbidden forbidden.json --slurpfile crawler crawler.json \
  '{nginx: "1.30.6", ways: {none: $none[0], address: $address[0], forbidden: $forbidden[0], crawler: $crawler[0]},
    log: {total: ($total | tonumber), $agents, $sources, weeks: ($weeks | tonumber), last_week: $last}}' > result.json
