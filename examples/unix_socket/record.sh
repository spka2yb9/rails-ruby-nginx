#!/usr/bin/env bash
# 第63章の「転送先がソケットのファイルの場合」と、第67章の「以前のPumaのbacklog」。
# bash unix_socket/record.sh で実行する。MySQLは使わない。ポートと /srv がほかの処理と重ならないように、専用の環境で動かす。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。unix_socket/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
source "$here/../waiting_tools/tools.sh"
if [[ -z "${work:-}" ]]; then
  work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
  prepare_nginx
  export work; unshare -Urnm bash "$here/record.sh"
  cp "$work/result.json" "$here/records.json"; cat "$here/records.json"
  exit
fi
trap 'stop_nginx; stop_puma' EXIT
ip link set lo up; mount -t tmpfs tmpfs /srv
shared=/srv/events/shared
socket=$shared/tmp/sockets/puma.sock control=$shared/control.sock
mkdir -p $shared/tmp/sockets
cd "$work"
# Nginxは、権限がなくてもファイルを開ける管理者の特権を外して動かす。
nginx() { setpriv --bounding-set=-all --inh-caps=-all "$work/bin/ld-linux-x86-64.so.2" --library-path "$work/bin" "$work/bin/nginx" -p "$work/" -c "$work/nginx.conf" -e "$work/logs/error.log" "$@"; }

# 使い方 boot <Pumaのバージョン> <ワーカーの数> <スレッドの数> <待ち受けるアドレス>
boot() {
  local gems=$BUNDLE_GEMFILE; [[ $1 == 7.2.0 ]] || gems=$here/Gemfile
  BUNDLE_GEMFILE=$gems bundle exec puma -w "$2" -t "$3:$3" -b "$4" --control-url "unix://$control" --control-token none "$here/config.ru" > puma.log 2>&1 &
  puma_pid=$!
  until [[ $(grep -cE 'Worker [0-9]+ \(PID: [0-9]+\) booted|\* Listening on' puma.log) -ge $(($2 + 1)) ]]; do
    kill -0 "$puma_pid" || { head -20 puma.log >&2; exit 1; }; sleep 0.1
  done
  grep -q "Puma version: $1" puma.log
}
page() { curl -q -s -o /dev/null -w '%{http_code} %{time_total}\n' --max-time 20 "$1"; }
# Pumaを除く、バックグラウンドで動かしたコマンドを待つ。
settle() { wait $(jobs -p | grep -vx "$puma_pid"); }

# 1　つながる場合と、つながらない理由ごとのエラーログ
sed "s|SHARED|$shared|" "$here/nginx.conf" > nginx.conf
mkdir cases
for name in ok stopped killed denied; do
  boot 7.2.0 2 5 "unix://$socket"; start_nginx; : > logs/access.log
  stat -c '%A' $socket > "cases/$name.mode"
  ss -lx | grep puma.sock > "cases/$name.ss"
  case $name in
    stopped) stop_puma ;;
    killed) kill -KILL "$puma_pid"; wait "$puma_pid" 2>/dev/null || true; puma_pid=''; sleep 1 ;;
    denied) chmod 600 $shared/tmp/sockets ;;
  esac
  page http://127.0.0.1:8080/events/12 > "cases/$name.page"
  chmod 755 $shared/tmp/sockets; ls $shared/tmp/sockets > "cases/$name.files"
  stop_nginx; mv logs/error.log "cases/$name.error"; mv logs/access.log "cases/$name.access"
  stop_puma; rm -f $socket $control
done

# 2　スレッドが1本のPumaに、2秒かかる集計を1件送り、続けて募集ページを8件送る。OSのキューの長さは2にする。
for version in 6.6.1 7.2.0; do
  for kind in unix tcp; do
    address=unix://$socket upstream="unix:$socket"
    [[ $kind == unix ]] || { address=tcp://127.0.0.1:9292; upstream=127.0.0.1:9292; }
    sed "s|unix:SHARED/tmp/sockets/puma.sock|$upstream|" "$here/nginx.conf" > nginx.conf
    boot $version 0 1 "$address?backlog=2"; start_nginx
    page 'http://127.0.0.1:8080/events/12?wait=2' > slow & sleep 0.5
    for i in {1..8}; do page http://127.0.0.1:8080/events/12 > "full.$version.$kind.$i" & done
    settle; stop_nginx; mv logs/error.log "full.$version.$kind.error"
    stop_puma; rm -f $socket $control
  done
done

# 3　ワーカーが2つ、スレッドが5本ずつのPumaに、9秒かかるリクエストを14件送る。待っている4件がどこで数えられるかを調べる。
for version in 6.6.1 7.2.0; do
  boot $version 2 5 tcp://127.0.0.1:9292
  for i in {1..14}; do page 'http://127.0.0.1:9292/events/12?wait=9' > "queue.$version.$i" & done; sleep 7
  curl -s --unix-socket $control http://localhost/stats > "stats.$version"; ss -ltn 'sport = :9292' > "ss.$version"
  settle; stop_puma; rm -f $control
done
ruby -rjson "$here/collect.rb" > result.json
