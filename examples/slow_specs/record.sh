#!/usr/bin/env bash
# 準備で作るレコードの数を変えて、同じテストの所要時間を記録する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/slow_specs/Gemfile" RAILS_ENV=test
bundle exec ruby -r ./intake/setup -e 'puts "準備が終わりました"'
bundle exec ruby slow_specs/record.rb
