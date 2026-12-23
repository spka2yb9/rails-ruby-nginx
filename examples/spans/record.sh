#!/usr/bin/env bash
# サンプリング用のスレッドが短い間隔で動けるように、スレッドを切り替える間隔を1ミリ秒にする。
log=$(mktemp); trap 'rm -f "$log"' EXIT
RAILS_LOG_FILE="$log" RUBY_THREAD_TIMESLICE=1 BUNDLE_GEMFILE="$PWD/measure_app/Gemfile" \
  bundle exec rspec spans/record_spec.rb --format documentation
