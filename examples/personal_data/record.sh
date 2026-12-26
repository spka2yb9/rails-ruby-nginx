#!/usr/bin/env bash
# 第17章「開示と削除の依頼」の記録。examples/ で bash record.sh personal_data を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
set -euo pipefail
cd "$(dirname "$0")"
RAILS_ENV=production bundle exec ruby record.rb "$1" >records.tmp
mv records.tmp records.json
