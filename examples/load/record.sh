#!/usr/bin/env bash
# bash record.sh load から呼ぶ。ローカル環境のPuma 1台に負荷をかける。
set -eEuo pipefail
trap 'echo "収録を中断しました。load/record.sh の $LINENO 行目を確認してください。" >&2' ERR
: "${LAB_PORT:?}" "${LAB_PASSWORD:?}"
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
source "$here/../waiting_tools/tools.sh"
export BUNDLE_GEMFILE="$here/../measure_app/Gemfile"
member=''
trap 'stop_nginx; stop_puma; [[ -z "$member" ]] || kill "$member" 2>/dev/null || true; rm -rf -- "$work"' EXIT
trap 'exit 130' INT TERM HUP
export APP_PORT=9364 MEMBER_PORT=9365 PLAIN_PORT=9366 LIMITED_PORT=9367 STRICT_PORT=9368
need_free $APP_PORT $MEMBER_PORT $PLAIN_PORT $LIMITED_PORT $STRICT_PORT
cd "$work"
prepare_nginx
mkdir public; cp "$here/busy.html" public/
sed -e "s/9292/$APP_PORT/" -e "s/listen 80;/listen 127.0.0.1:$LIMITED_PORT;/" -e 's#/srv/events/current/public#public#' \
  -e "s/PLAIN_PORT/$PLAIN_PORT/" -e "s/STRICT_PORT/$STRICT_PORT/" "$here/limit.nginx.conf" > nginx.conf
ruby "$here/member_service.rb" & member=$!
# 途中で満員にならないように、定員を増やしておく。
bundle exec ruby -r "$here/../measure_app/app" \
  -e 'EventsApp.initialize!; LabTables.create; LabTables.fill(members: 700, capacity: 100_000)'
PUMA_READY="http://127.0.0.1:$APP_PORT/up" start_puma puma.log -w 2 -t 5:5 -b "tcp://127.0.0.1:$APP_PORT" "$here/config.ru"
export PUMA_PID=$puma_pid
start_nginx
timeout 200 bundle exec ruby "$here/send.rb" "${LOAD_PART:-all}" > result.json
if [[ -s logs/access.log ]]; then (cd logs && bash "$here/peak.sh") >&2; fi
if [[ -z "${LOAD_PART:-}" ]]; then cp result.json "$here/records.json"; fi
cat result.json
