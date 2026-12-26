#!/usr/bin/env bash
# 第96章の「更新するgemの範囲を小さくする」。bash gem_update/record.sh で直接実行する。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
ruby "$here/record.rb" > "$here/result.json"
mv "$here/result.json" "$here/records.json"
