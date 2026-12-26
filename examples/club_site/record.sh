#!/usr/bin/env bash
# 第13章「漏えいしたパスワード」「設定と選び方」の記録。examples/ で bash record.sh club_site を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# この記録は、インターネットのPwned Passwordsに接続する。送信するのは、教材のために作ったパスワードのSHA-1の先頭5文字だけ。
set -euo pipefail
cd "$(dirname "$0")"
export BUNDLE_GEMFILE="$PWD/Gemfile" RAILS_ENV=test
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# run <スクリプト> <設定…>　設定ごとに別のプロセスとデータベースを使い、同時に実行する。
run() {
  for option in "${@:2}"; do OPTION=$option bundle exec ruby "$1.rb" "$work/$1-$option.json" & done
  for job in $(jobs -p); do wait "$job"; done
}
run attacks now length lock leaked login
run requests now timeout landing landing_only name
bundle exec ruby collect.rb "$work" >"$work/records.json"
cp "$work/records.json" records.json
