#!/usr/bin/env bash
# 一時ディレクトリに共有リポジトリと2人分のローカルリポジトリを作り、gitとRSpecの出力を記録する。
set -euo pipefail
ruby merge/record.rb
