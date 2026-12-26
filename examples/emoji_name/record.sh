#!/usr/bin/env bash
# 渡されたMySQLに文字コードが utf8mb3 のテーブルを作り、絵文字を保存したときのエラーと、utf8mb4 に変えた結果を記録する。
set -euo pipefail
export MYSQL_CONTAINER="${1:-$MYSQL_CONTAINER}"
LAB_WORK=$(mktemp -d); export LAB_WORK
trap 'rm -rf -- "$LAB_WORK"' EXIT
timeout 120 bundle exec ruby emoji_name/record.rb
