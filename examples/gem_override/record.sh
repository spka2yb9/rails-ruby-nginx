#!/usr/bin/env bash
# 第96章の「非推奨の警告」。bash gem_override/record.sh で直接実行する。MySQLは使わない。
set -euo pipefail
ruby "$(dirname "$0")/record.rb"
