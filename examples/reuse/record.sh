#!/usr/bin/env bash
# 第63章の「接続の再利用と接続数の上限」。bash reuse/record.sh で実行する。MySQLは使わない。
# ほかの処理とポートが重ならないように、専用のネットワークの中で動かす。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。reuse/record.sh の $LINENO 行目を確認してください。" >&2' ERR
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
cd "$work"
configure() { sed "s/KEEPALIVE/$1/; s/CONNECTIONS/$2/" "$here/nginx.conf" > nginx.conf; }
start_puma puma.log -b tcp://127.0.0.1:9292 -t 32:32 "$here/config.ru"

# 1　1本の接続を使い回し、間隔を空けて2件目を送る。
for timeout in 5s 75s; do
  configure $timeout 1024; start_nginx; : > logs/access.log
  ruby "$here/balancer.rb" 3 5 8 > "reuse.$timeout"
  stop_nginx; cp logs/access.log "access.$timeout"
done
# 2　1秒かかるリクエストを同時に送り、接続数の上限を超えた場合の結果を数える。
for limit in 20 1024; do
  for count in 5 20; do
    configure 75s $limit; start_nginx; : > logs/error.log
    ruby "$here/burst.rb" $count > "burst.$limit.$count"
    stop_nginx; grep -o '\[.*' logs/error.log > "error.$limit.$count" || true
  done
done
# 3　開けるファイルの数の上限を1,024に下げ、それより大きい値を書いた設定で起動する。
configure 75s 4096; : > logs/error.log
(ulimit -n 1024; start_nginx; stop_nginx)
grep -o '\[warn\].*' logs/error.log > warning
# 4　開けるファイルの数の上限を40に下げたPumaに接続を45本開き、1秒待つ。
stop_puma
(trap stop_puma EXIT; ulimit -Sn 40; start_puma limited.log -b tcp://127.0.0.1:9292 -t 5:5 "$here/config.ru"
 (trap - EXIT; ulimit -Sn 1024; ruby -rsocket -e 'sockets = Array.new(45) { TCPSocket.new("127.0.0.1", 9292) }; sleep 1'))
grep 'Too many open files' limited.log | cut -d' ' -f4- | uniq -c > limited
ruby -rjson "$here/collect.rb" > result.json
