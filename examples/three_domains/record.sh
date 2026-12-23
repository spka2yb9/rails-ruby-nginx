#!/usr/bin/env bash
# 在庫の引き当てと経費申請の承認を、予約サービスと同じ方法と、業務に合わせて変更した方法で実行し、結果を記録する。
set -euo pipefail
BUNDLE_GEMFILE="$PWD/notices/Gemfile" RAILS_ENV=test bundle exec ruby three_domains/record.rb
