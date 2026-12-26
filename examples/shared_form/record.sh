#!/usr/bin/env bash
# 第82章の「共有キャッシュ」。第50章のアプリを、共有キャッシュを有効にしたNginxの後ろで動かし、フォームのある募集ページから2人が申し込む。
# 使い方　bash shared_form/record.sh（examples/ で実行）
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
source "$here/../waiting_tools/tools.sh"
trap 'stop_nginx; stop_puma; rm -rf "$work"' EXIT
need_free 8443 9292
export BUNDLE_GEMFILE="$here/../page_script/Gemfile" APP_ROOT="$work/app" ARRIVALS="$work/arrivals" PUMA_PORT=8443
export PUMA_READY=http://127.0.0.1:9292/_test/ready
make_certificate events.example.com
prepare_nginx; cp "$here/nginx.conf" "$work/"
# try <結果の名前> <Nginxの設定> [第50章のアプリに重ねるディレクトリ…]
try() {
  rm -rf "$work/app" "$work/cache"; cp -r "$here/../page_script/page" "$work/app"; : >"$ARRIVALS"
  cp "$here/nginx/$2.conf" "$work/way.conf"
  local from
  for from in "${@:3}"; do cp -r "$here/ways/$from/." "$work/app/"; done
  start_puma "$work/puma.log" -e production -b tcp://127.0.0.1:9292 "$here/../page_script/config.ru"; start_nginx
  node "$here/visit.mjs" >"$work/$1.json"
  stop_nginx; stop_puma
}
try default default cached
try cookie cookie cached
try page page cached
try token default cached token
jq -n '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr(".json")), value: .}] | from_entries' "$work"/{default,cookie,page,token}.json >"$work/all"
cp "$work/all" "$here/records.json"
