#!/usr/bin/env bash
# 開催レポートの変更履歴を作り、仕様化テストとリファクタリングの各手順でRSpecを実行する。
set -euo pipefail
RAILS_ENV=test bundle exec ruby event_report/record.rb
