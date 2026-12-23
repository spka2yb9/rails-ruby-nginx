#!/usr/bin/env bash
# 席の案内の設計案とレビュー中の差分を同じテストで実行し、問い合わせの調査と引き継ぎ文のSQLを記録する。
set -euo pipefail
RAILS_ENV=test bundle exec ruby design_review/record.rb
