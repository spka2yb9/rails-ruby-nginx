#!/usr/bin/env bash
# 第14章「権限の判定をまとめる」「Punditの使い方」の記録。examples/ で bash record.sh roster_policy を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
set -euo pipefail
cd "$(dirname "$0")"
export BUNDLE_GEMFILE="$PWD/Gemfile"
RAILS_ENV=test bundle exec ruby record.rb
