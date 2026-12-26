#!/usr/bin/env bash
# 第36章の記録。examples/ で bash record.sh fee を実行すると、このファイルが呼ばれる。MySQLは使わない。
# gemの置き場所は環境変数 BUNDLE_PATH で変えられる。コードは一時ディレクトリにコピーしてから変更する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/fee/Gemfile"
bundle exec ruby fee/record.rb
