#!/usr/bin/env bash
# 第92章の「前のURLと検索結果」。examples/ で bash record.sh old_urls を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
export BUNDLE_GEMFILE="$here/../tenants/Gemfile"
RAILS_ENV=test bundle exec ruby "$here/seed.rb" >"$work/seed.json"
source "$here/../waiting_tools/tools.sh"
trap 'stop_nginx; stop_puma; rm -rf "$work"' EXIT
need_free 8443 9292
export DATABASE_URL="mysql2://recorder:$LAB_PASSWORD@127.0.0.1:$LAB_PORT/rails_lab_recording"
export APP_ROOT="$work/site" CURL_CA_BUNDLE="$work/cert.pem"
cp -r "$here/site" "$work/site"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=events.example.com \
  -addext 'subjectAltName=DNS:events.example.com,DNS:yoyaku.satoyama.example' -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
prepare_nginx; cp "$here/nginx.conf" "$work/"
use() { cp "$here/ways/$1.conf" "$work/old.conf"; nginx -s reload; sleep 0.5; }
cp "$here/ways/notice.conf" "$work/old.conf"
start_puma "$work/puma.log" -e production -b tcp://127.0.0.1:9292 "$here/config.ru"; start_nginx

for way in notice top page; do use "$way"; ruby "$here/visit.rb" pages >"$work/$way.json"; done
# 本文に載せる確認用のスクリプトを、接続先だけを記録用のNginxに変えて実行する。
(cd "$work" && sed 's/:443:events.example.com:443/:443:127.0.0.1:8443 --connect-to events.example.com:443:127.0.0.1:8443/' "$here/check.sh" | bash) >"$work/check.txt"
jq -Rn --rawfile count "$work/check.txt" '{count: $count, lines: [inputs]}' "$work/moved.txt" >"$work/checked.json"
ids=$(jq -r '[.coming, .over][] | last.url | split("/")[-1]' "$work/page.json")
ruby "$here/visit.rb" titles $ids >"$work/titles.json"
# 題と説明を付ける前の画面
sed -i '0,/<h1>/{/<h1>/!d}' "$work/site/app/views/events/show.html.erb"; stop_puma
start_puma "$work/puma.log" -e production -b tcp://127.0.0.1:9292 "$here/config.ru"
ruby "$here/visit.rb" titles $ids >"$work/untitled.json"

export WORK="$work" WAYS="$here/ways" KEY_HASH
KEY_HASH=$(openssl x509 -in "$work/cert.pem" -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64)
node "$here/again.mjs" >"$work/again.json"

jq -n --slurpfile notice "$work/notice.json" --slurpfile top "$work/top.json" --slurpfile page "$work/page.json" --slurpfile check "$work/checked.json" \
  --slurpfile titles "$work/titles.json" --slurpfile untitled "$work/untitled.json" --slurpfile again "$work/again.json" \
  --arg versions "Rails 8.1.2、MySQL 8.4.13、Puma 7.2.0、Nginx 1.30.6" \
  '{versions: $versions, ways: {notice: $notice[0], top: $top[0], page: $page[0]}, check: $check[0], titles: $titles[0], untitled: $untitled[0], again: $again[0]}' >"$work/all.json"
cp "$work/all.json" "$here/records.json"
