#!/usr/bin/env bash
# record.sh same_error から呼び出す。完了画面が500になる原因を6通り作り、それぞれ同じコマンドで調べる。
# ネットワークも分離するので、外部のDNSや地図サービスには接続しない。
set -eEuo pipefail
trap 'echo "記録を中断しました。same_error/record.sh の $LINENO 行目を確認してください。" >&2' ERR
export LAB_WORK=$(mktemp -d)
trap 'rm -rf -- "$LAB_WORK"' EXIT
export BUNDLE_GEMFILE="$PWD/waiting_tools/Gemfile"
echo 'deploy:x:1001:1001::/srv:/bin/bash' > "$LAB_WORK/passwd"
echo 'deploy:x:1001:' > "$LAB_WORK/group"
printf '127.0.0.1 localhost app02\n127.0.20.1 maps.example.net\n' > "$LAB_WORK/hosts"
echo 'hosts: files' > "$LAB_WORK/nsswitch.conf"
unshare -U --map-user=1001 --map-group=1001 --keep-caps -n -m -u -p -f --mount-proc --kill-child bash -c '
  ip link set lo up && mount -t tmpfs -o size=16m tmpfs /srv && hostname app02 &&
  for file in passwd group hosts nsswitch.conf; do mount --bind "$LAB_WORK/$file" "/etc/$file"; done &&
  exec bundle exec ruby same_error/record.rb'
