#!/usr/bin/env bash
# 第97章の「公開直後のバージョン」。bash gem_release/record.sh で直接実行する。MySQLは使わない。
# Bundler 4.1.2 を使う（gem install bundler -v 4.1.2）。架空のgemの配布サーバーはこのPCの中で動かし、外部には接続しない。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
ruby "$here/record.rb" > "$here/result.json"
mv "$here/result.json" "$here/records.json"
