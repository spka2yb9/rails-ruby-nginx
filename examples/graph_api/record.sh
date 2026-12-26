#!/usr/bin/env bash
# 同じ画面に必要なデータを、RESTとGraphQLで取得して比べる。
set -euo pipefail
BUNDLE_GEMFILE="$PWD/graph_api/Gemfile" RAILS_ENV=test bundle exec ruby graph_api/record.rb
