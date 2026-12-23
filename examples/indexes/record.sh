#!/usr/bin/env bash
BUNDLE_GEMFILE="$PWD/measure_app/Gemfile" bundle exec rspec indexes/record_spec.rb --format documentation
