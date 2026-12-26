#!/usr/bin/env bash
# 第80章の「大量の行をまとめて保存する」。record.sh bulk_write から呼び出す。
set -euo pipefail
: "${LAB_PORT:?bash record.sh bulk_write から実行してください}"
here=$(cd "$(dirname "$0")" && pwd)
bundle exec ruby "$here/record.rb" > "$here/result.json"
mv "$here/result.json" "$here/records.json"
cat "$here/records.json"
