#!/usr/bin/env bash
BUNDLE_GEMFILE="$PWD/notices/Gemfile" RAILS_ENV=test bundle exec rspec idempotency/record_spec.rb --format documentation
