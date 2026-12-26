#!/usr/bin/env bash
BUNDLE_GEMFILE="$PWD/measure_app/Gemfile" bundle exec rspec statement_digest/record_spec.rb --format documentation
