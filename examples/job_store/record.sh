#!/usr/bin/env bash
BUNDLE_GEMFILE="$PWD/job_store/Gemfile" RAILS_ENV=test bundle exec ruby job_store/record.rb
