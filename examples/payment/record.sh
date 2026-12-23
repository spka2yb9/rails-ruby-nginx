#!/usr/bin/env bash
BUNDLE_GEMFILE="$PWD/notices/Gemfile" RAILS_ENV=test bundle exec rspec payment/record_spec.rb --format documentation
