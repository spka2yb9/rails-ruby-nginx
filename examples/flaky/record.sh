#!/usr/bin/env bash
# テストデータの作り方、テストダブルの種類、レイヤーごとのテストで見つかる不具合を記録する。
set -euo pipefail
BUNDLE_GEMFILE="$PWD/flaky/Gemfile" RAILS_ENV=test bundle exec ruby flaky/record.rb
