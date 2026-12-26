#!/usr/bin/env bash
# 第53章の「入力によって処理が終わらなくなる正規表現」。bash slow_regexp/record.sh で直接実行する。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
ruby "$here/record.rb" > "$here/result.json"
mv "$here/result.json" "$here/records.json"
