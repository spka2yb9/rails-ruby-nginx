#!/usr/bin/env bash
# キャンセル待ちの処理を、条件、同時の操作、デプロイの途中、停止と復旧に分けて実行し、結果を記録する。
set -euo pipefail
BUNDLE_GEMFILE="$PWD/notices/Gemfile" RAILS_ENV=test bundle exec ruby waitlist/record.rb
