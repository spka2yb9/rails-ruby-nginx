#!/usr/bin/env bash
# record.sh pool から呼び出す。引数は、使い捨てのMySQLのコンテナ名。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。pool/record.sh の $LINENO 行目を確認してください。" >&2' ERR
: "${LAB_PORT:?}" "${LAB_PASSWORD:?}" "${1:?}"
here=$(cd "$(dirname "$0")" && pwd); database=$1
work=$(mktemp -d)
source "$here/../waiting_tools/tools.sh"
trap 'stop_puma; rm -rf -- "$work"' EXIT
need_free 9292
cd "$work"
bundle exec ruby "$here/../route/seed.rb"
sql() { docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$database" mysql -h127.0.0.1 -uroot -NBr -e "$1"; }
sql "GRANT PROCESS ON *.* TO recorder"
export RAILS_LOG_FILE="$work/rails.log"
send() { bundle exec ruby "$here/send.rb" "$@"; }
puma() { export RAILS_MAX_THREADS=$1 DB_CHECKOUT_TIMEOUT=$2; start_puma puma.log -b tcp://127.0.0.1:9292 "${@:3}" "$here/config.ru"; }
# スキーマの読み込みとコネクションの作成を先に済ませてから、記録を空にする。
warm() { send many "$1" "$2" >/dev/null; clean; }
clean() { : > app.jsonl; : > stat.jsonl; : > rails.log; }
keep() { sleep 0.1; mkdir -p "$1"; mv app.jsonl stat.jsonl rails.log client.jsonl "$1/"; }

# 1　書き方ごとに、コネクションを占有する時間を調べる。
puma 5 5 -t 5:5
for style in each within connection block; do
  warm 5 $style; send many 1 $style > client.jsonl; keep "style.$style"
done
stop_puma

# 2　5件を続けて送る。コネクションの上限、タイムアウトの秒数、書き方を変える。
for setting in '2 1' '2 5' '5 5'; do
  puma $setting -t 5:5
  for style in within each; do
    warm 2 $style; send many 5 $style > client.jsonl; keep "many.${setting/ /.}.$style"
  done
  stop_puma
done
puma 5 5 -t 5:5; warm 5 each; sleep 0.3; : > client.jsonl; keep stat.idle
curl -q -s -o /dev/null http://127.0.0.1:9292/leak; sleep 0.3; clean; sleep 0.3; : > client.jsonl; keep stat.leak
stop_puma

# 3　同じ申し込みが遅くなる原因を4通り用意する。
for cause in thread pool sql lock; do
  puma "$([[ $cause == pool ]] && echo 2 || echo 5)" 5 -t 5:5
  warm 2 seat; send cause $cause > client.jsonl; keep "cause.$cause"
  stop_puma
done

# 4　1台分のコネクションの数と、MySQLの上限に達したときのエラーを調べる。
count() { sql "SELECT COUNT(*) FROM information_schema.processlist WHERE USER='recorder'" 2>/dev/null; }
puma 5 5 -w 2 -t 5:5; count > total.before
send many 30 within > client.jsonl; count > total.after; keep total
stop_puma
sql "SET GLOBAL max_connections=6"
puma 5 5 -w 2 -t 5:5; clean
send many 20 within > client.jsonl; keep refused
stop_puma
ruby -rjson "$here/collect.rb" > result.json
cp result.json "$here/records.json"; cat result.json
