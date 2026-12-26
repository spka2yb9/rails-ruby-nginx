#!/usr/bin/env bash
# 第94章の記録。examples/ で bash record.sh reservation_split を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# PARTS に名前を渡すと、その部分だけを試して結果を表示する。
set -euo pipefail
RAILS_ENV=test bundle exec ruby reservation_split/record.rb
