#!/usr/bin/env bash
# 第18章「Gitの差分」の記録。examples/ で bash record.sh review_history を実行すると呼ばれる。MySQLは使わない。
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp)
trap 'rm -f "$work"' EXIT
ruby history.rb >"$work"
cat "$work" >records.json
