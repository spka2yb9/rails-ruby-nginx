#!/usr/bin/env bash
# 2つの団体のデータを用意し、経路ごとの絞り込み、書き忘れを防ぐ方法、既存データの移行を記録する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/tenants/Gemfile"
RAILS_ENV=test bundle exec ruby tenants/record.rb
