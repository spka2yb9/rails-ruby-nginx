#!/usr/bin/env bash
# 小さなRailsアプリのリポジトリを一時ディレクトリに作り、届いたプルリクエストをgitで分けて、RSpecの結果を記録する。
set -euo pipefail
unset BUNDLE_PATH
ruby large_change/record.rb
