#!/usr/bin/env bash
# 第97章の「外部サービス」の記録。examples/ で bash record.sh inquiry_summary を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# 生成AIの代わりのサーバーはこのPCの中で動かし、外部には接続しない。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export APP_ROOT="$work" RAILS_ENV=test
export DATABASE_URL="mysql2://recorder:$LAB_PASSWORD@127.0.0.1:$LAB_PORT/rails_lab_recording"
bundle exec ruby "$here/record.rb" >"$work/records.json"
cp "$work/records.json" "$here/records.json"
