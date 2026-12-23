#!/usr/bin/env bash
# record.sh full_disk から呼び出す。/srv を16MBのtmpfsにして、ディスクの容量が不足した状態を作る。
set -eEuo pipefail
trap 'echo "記録を中断しました。full_disk/record.sh の $LINENO 行目を確認してください。" >&2' ERR
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
source waiting_tools/tools.sh
export BUNDLE_GEMFILE="$PWD/measure_app/Gemfile"
need_free 9392 9393 9394
prepare_nginx
cp full_disk/nginx.conf "$work/"
export LAB_WORK="$work" LAB_NGINX="$work/bin/ld-linux-x86-64.so.2 --library-path $work/bin $work/bin/nginx -p $work/ -c $work/nginx.conf -e $work/logs/error.log"
echo 'deploy:x:1001:1001::/srv:/bin/bash' > "$work/passwd"
unshare -U --map-user=1001 --map-group=1001 --keep-caps -m -u -p -f --mount-proc --kill-child bash -c '
  mount -t tmpfs -o size=16m tmpfs /srv && mount --bind "$LAB_WORK/passwd" /etc/passwd && hostname app02 &&
  exec bundle exec ruby full_disk/record.rb'
