#!/usr/bin/env bash
# unshare の中で実行する。外部につながらないネットワークを作り、記録に使う4つのサーバーのアドレスを割り当てる。
set -euo pipefail
ip link set lo up
for address in 198.51.100.7 198.51.100.66 10.0.1.21 169.254.169.254; do ip address add "$address/32" dev lo; done
cat >"$1/hosts" <<'HOSTS'
127.0.0.1 localhost
198.51.100.7 photos.example.org
198.51.100.66 attacker.example.net
10.0.1.21 photo.attacker.example.net
HOSTS
mount --bind "$1/hosts" /etc/hosts
exec ruby "$(dirname "$0")/fetch.rb"
