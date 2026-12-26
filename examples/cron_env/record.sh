#!/usr/bin/env bash
export MYSQL_CONTAINER="${1:-$MYSQL_CONTAINER}" BUNDLE_GEMFILE="$PWD/reminders/app/Gemfile"
bundle exec ruby cron_env/record.rb
