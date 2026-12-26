#!/usr/bin/env bash
# 第97章の「自分で書くか」の記録。examples/ で bash record.sh calendar_file を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export BUNDLE_GEMFILE="$here/Gemfile"
export DATABASE_URL="mysql2://recorder:$LAB_PASSWORD@127.0.0.1:$LAB_PORT/rails_lab_recording"
bundle exec ruby "$here/record.rb"
