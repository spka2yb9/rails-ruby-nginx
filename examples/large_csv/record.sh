#!/usr/bin/env bash
# MySQLは使わない。bash large_csv/record.sh で直接実行する。
set -euo pipefail
cd "$(dirname "$0")"
result=$(ruby record.rb)
printf '%s\n' "$result" > records.json
