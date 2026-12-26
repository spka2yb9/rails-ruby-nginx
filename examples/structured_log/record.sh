#!/usr/bin/env bash
log=$(mktemp); trap 'rm -f "$log"' EXIT
RAILS_LOG_FILE="$log" BUNDLE_GEMFILE="$PWD/measure_app/Gemfile" bundle exec ruby structured_log/record.rb
