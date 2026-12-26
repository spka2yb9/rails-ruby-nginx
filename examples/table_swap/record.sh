#!/usr/bin/env bash
# 渡されたMySQLのテーブルを、ALTER TABLE と pt-online-schema-change で変更する。
set -euo pipefail
export MYSQL_CONTAINER="${1:-$MYSQL_CONTAINER}"
LAB_WORK=$(mktemp -d); export LAB_WORK
trap 'rm -rf -- "$LAB_WORK"' EXIT
timeout 170 bundle exec ruby table_swap/record.rb
