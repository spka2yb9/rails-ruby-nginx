#!/usr/bin/env bash
# record.sh stuck_ddl から呼び出す。テーブルの変更が止まっている間のMySQLの状態と、止める方法ごとの結果を記録する。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export BUNDLE_GEMFILE="$here/../waiting_tools/Gemfile"
result=$(bundle exec ruby "$here/record.rb")
printf '%s\n' "$result" > "$here/records.json"
