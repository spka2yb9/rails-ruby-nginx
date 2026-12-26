#!/usr/bin/env bash
# 第5〜7章。コピーしたアプリで、RSpec、マイグレーション、Railsコンソールのコマンドを実行し、出力を記録する。
set -euo pipefail
BUNDLE_GEMFILE="$PWD/flaky/Gemfile" bundle exec ruby first_commands/record.rb
