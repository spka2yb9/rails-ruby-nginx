#!/usr/bin/env bash
# 第90章「エラー監視サービスに送られる個人情報」の記録。examples/ で bash record.sh error_report を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export BUNDLE_GEMFILE="$here/Gemfile"
work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
for mode in default next masked; do bundle exec ruby "$here/record.rb" "$mode" >"$work/$mode.json"; done
jq -s 'map({(.mode): .}) | add' "$work"/{default,next,masked}.json >"$here/records.json"
