#!/usr/bin/env bash
# 教材用のCSVを作り、前のシステムからの移行を3通りの進め方で実行して、件数、金額、移さなかった行を記録する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/tenants/Gemfile"
RAILS_ENV=test bundle exec ruby legacy_import/record.rb
