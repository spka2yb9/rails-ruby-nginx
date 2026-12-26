#!/usr/bin/env bash
# unshare の中で実行する。外部につながらないネットワークを作り、社内の管理画面と外部のサイトとして応答するアドレスを割り当てる。
set -euo pipefail
ip link set lo up
for address in 10.0.1.21 198.51.100.66; do ip address add "$address/32" dev lo; done
exec bundle exec ruby "$(dirname "$0")/network.rb" "$1"
