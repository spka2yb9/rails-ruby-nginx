#!/usr/bin/env bash
BUNDLE_GEMFILE="$PWD/notices/Gemfile" RAILS_ENV=test bundle exec ruby repair_records/record.rb
