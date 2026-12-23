#!/usr/bin/env bash
# record.sh route から呼び出す。引数は、使い捨てのMySQLのコンテナ名。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。route/record.sh の $LINENO 行目を確認してください。" >&2' ERR
: "${LAB_PORT:?}" "${LAB_PASSWORD:?}" "${1:?}"
here=$(cd "$(dirname "$0")" && pwd); database=$1
work=$(mktemp -d); relay=''
source "$here/../waiting_tools/tools.sh"
trap 'stop_nginx; stop_puma; [[ -z "$relay" ]] || kill "$relay"; rm -rf -- "$work"' EXIT
need_free 8443 8444 9292
cd "$work"
prepare_nginx; make_certificate events.example.com
mkdir -p public/assets; echo '受付は12時からです。' > public/assets/guide.txt
bundle exec ruby "$here/seed.rb"
sql() { docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$database" mysql --default-character-set=utf8mb4 -h127.0.0.1 -uroot -NBr -e "$1"; }
page() { curl -q --noproxy '*' --max-time 15 -sS --cacert cert.pem --resolve "events.example.com:$1:127.0.0.1" "${@:2}"; }

# 4件のリクエストを送り、Nginx、Rails、MySQLのログを集める。募集ページの処理中に、ほかのリクエストを送る。
sql "SET GLOBAL log_output='TABLE', slow_query_log=1, long_query_time=0"
export SHOW_WAIT=0.3 RAILS_LOG_FILE="$work/rails.log"
for mode in pass none; do
  cp "$here/nginx.conf" nginx.conf
  [[ $mode == pass ]] || sed -i '/X-Request-Id/d' nginx.conf
  start_puma puma.log -C "$here/puma.rb" "$here/config.ru"
  start_nginx
  # テーブル定義の読み込みを先に済ませる。
  for _ in {1..8}; do page 8443 -o /dev/null "https://events.example.com:8443/events/12" & done; wait $(jobs -p | grep -v "^$puma_pid$")
  : > rails.log; : > logs/access.log; sql "TRUNCATE mysql.slow_log"
  site=https://events.example.com:8443
  page 8443 -D show.head "$site/events/12" >show.body & first=$!
  sleep 0.12
  page 8443 -D asset.head "$site/assets/guide.txt" >/dev/null
  page 8443 -D missing.head "$site/events/99" >/dev/null
  page 8443 -D create.head -X POST "$site/events/12/reservations" >/dev/null
  wait "$first"
  sql "SELECT CONVERT(sql_text USING utf8mb4) FROM mysql.slow_log WHERE db='rails_lab_recording' AND CONVERT(sql_text USING utf8mb4) LIKE '%request_id%' ORDER BY start_time" > slow.log
  mkdir "$mode"; mv rails.log logs/access.log slow.log ./*.head show.body "$mode/"
  stop_nginx; stop_puma
done
sql "SET GLOBAL slow_query_log=0"

# curlでレスポンスタイムを測る。8444番ポートは、片道20ミリ秒遅らせるプロキシ。
export SHOW_WAIT=0; unset RAILS_LOG_FILE
cp "$here/nginx.conf" nginx.conf
start_puma puma.log -C "$here/puma.rb" "$here/config.ru"
start_nginx
ruby "$here/relay.rb" 8444 8443 0.02 & relay=$!
sleep 0.5
cat > times <<'W'
dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} first=%{time_starttransfer} total=%{time_total} status=%{http_code} size=%{size_download}\n
W
near=https://events.example.com:8443 far=https://events.example.com:8444
for _ in {1..12}; do page 9292 -o /dev/null http://127.0.0.1:9292/events/12 & done
wait $(jobs -p | grep -vE "^($puma_pid|$relay)$")
# 同じ測定を3回行い、合計が最も短い回を残す。
: > measured
for _ in 1 2 3; do
  echo "puma $(page 9292 -o /dev/null -w @times http://127.0.0.1:9292/events/12)"
  echo "nginx $(page 8443 -o /dev/null -w @times "$near/events/12")"
  echo "far $(page 8444 -o /dev/null -w @times "$far/events/12")"
  page 8444 -o /dev/null -o /dev/null -w @times "$far/events/12" "$far/events/12" | tail -1 | sed 's/^/again /'
  echo "slow $(page 8444 -o /dev/null -w @times "$far/events/12/roster?rows=10&slow=1")"
  echo "large $(page 8444 -o /dev/null --limit-rate 1200k -w @times "$far/events/12/roster?rows=60000")"
done >> measured
ruby -rjson "$here/collect.rb" "$database" > result.json
cp result.json "$here/records.json"
cat result.json
