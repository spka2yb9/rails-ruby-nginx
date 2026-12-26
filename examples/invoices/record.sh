#!/usr/bin/env bash
# 第58章「請求書と消費税」の記録。examples/ で bash record.sh invoices を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
set -euo pipefail
cd "$(dirname "$0")"
bundle exec ruby record.rb >records.tmp
mv records.tmp records.json
