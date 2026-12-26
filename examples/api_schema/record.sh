#!/usr/bin/env bash
# 予約APIのレスポンスを、OpenAPIの仕様書と照合する。
set -euo pipefail
BUNDLE_GEMFILE="$PWD/api_schema/Gemfile" RAILS_ENV=test bundle exec ruby api_schema/record.rb
