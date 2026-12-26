#!/usr/bin/env bash
# 第97章の「gemをやめる手順」の記録。examples/ で bash record.sh gem_removal を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export BUNDLE_GEMFILE="$here/Gemfile"
export DATABASE_URL="mysql2://recorder:$LAB_PASSWORD@127.0.0.1:$LAB_PORT/rails_lab_recording"
ruby "$here/record.rb" > "$here/result.json"
mv "$here/result.json" "$here/records.json"
