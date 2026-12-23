#!/usr/bin/env bash
# 受付処理を書く場所を変えたコードに同じ仕様変更を適用し、RSpecの結果と呼び出しの順番を記録する。
set -euo pipefail
RAILS_ENV=test bundle exec ruby intake/record.rb
