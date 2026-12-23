#!/usr/bin/env bash
# 教材用に作成したロードバランサーのログを集計する。MySQLは使わない。
#   bash alb_log/record.sh
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
node write.mts 12:15 | gzip > "$work/alb-1215.log.gz"
cd "$work"
run() { sed -n "/#region $1/,/#endregion/p" "$here/count.sh" | bash; }
jq -n --arg errors "$(run errors)" --arg people "$(run people)" --arg unseen "$(run unseen)" \
  --arg line "$(zcat alb-1215.log.gz | awk '$9 == 500 && !n++ { print $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15 }')" \
  '{$line, $errors, people: ($people | tonumber), unseen: ($unseen | tonumber)}' > "$here/records.json"
