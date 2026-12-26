#!/usr/bin/env bash
# 依頼文の書き方だけが違う差分を同じテストで実行し、レビューで使うコマンドの出力を記録する。
set -euo pipefail
RAILS_ENV=test bundle exec ruby ai_change/record.rb
