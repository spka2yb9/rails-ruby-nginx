#!/usr/bin/env bash
# 7月8日から14日までのリクエストを実行し、ロードバランサーのログを集計する。
set -euo pipefail
here=$PWD/leak_check
WORK=$(mktemp -d); export WORK
trap 'rm -rf -- "$WORK"' EXIT
RAILS_ENV=test bundle exec ruby leak_check/record.rb
cd "$WORK"
gzip -n alb-*.log
run() { sed -n "/#region $1/,/#endregion/p" "$here/count.sh" | bash; }
requests=$(run requests)
run keep
check=$(run check)
# 保存した後で1行だけ削除したファイルは、ハッシュ値が一致しない。
gzip -d alb-0711.log.gz && sed -i '$d' alb-0711.log && gzip -n alb-0711.log
changed=$(run check 2>&1 || true)
jq --arg requests "$requests" --arg check "$check" --arg changed "$changed" \
  '. + {$requests, $check, $changed}' data.json > "$here/records.json"
