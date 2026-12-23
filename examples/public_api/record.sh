#!/usr/bin/env bash
# 画面とAPIに同じ申し込みを送り、レスポンスを記録する。トークンはこのプロセスの中だけで使う。
set -euo pipefail
# トークンの送り方とNginxのログ。送る値はダミーの文字列で、本物のトークンではない。
ACCESS_LOG=$(docker run --rm -i --entrypoint sh nginx:1.30.6 -s <<'SH'
cat >/tmp/nginx.conf <<'CONF'
events {}
http {
  access_log /tmp/access.log;
  server { listen 8080; return 201; }
}
CONF
nginx -c /tmp/nginx.conf
url=http://127.0.0.1:8080/api/v1/events/7/reservations
curl -s -A guide-site -X POST -H "Authorization: Bearer SAMPLE-TOKEN" "$url"
curl -s -A guide-site -X POST "$url?token=SAMPLE-TOKEN"
sed 's/\[[^]]*\]/[時刻]/' /tmp/access.log
SH
)
export ACCESS_LOG
RAILS_ENV=test bundle exec ruby public_api/record.rb
