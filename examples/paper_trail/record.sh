#!/usr/bin/env bash
# 第39章「gemの変更履歴」の記録。examples/ で bash record.sh paper_trail を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
set -euo pipefail
cd "$(dirname "$0")"
export BUNDLE_GEMFILE="$PWD/Gemfile"
RAILS_ENV=test bundle exec ruby record.rb
