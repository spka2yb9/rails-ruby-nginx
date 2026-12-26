#!/usr/bin/env bash
# 第80章「急に遅くなったSQL」の記録。examples/ で bash record.sh plan_change を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
BUNDLE_GEMFILE="$PWD/measure_app/Gemfile" bundle exec rspec plan_change/record_spec.rb --format documentation
