#!/usr/bin/env bash
# 1枚0.7円の用紙を、型の違う3つのカラムに保存し、読み出した値と検索の結果を記録する。
set -euo pipefail
timeout 60 bundle exec ruby unit_prices/record.rb
