#!/usr/bin/env bash
# 第97章の「gemの調査」と「ライセンス」。API=<ディレクトリ> bash gem_facts/record.sh で直接実行する。MySQLは使わない。
# icalendar 2.14.0を先にインストールしておく。APIには、RubyGems.orgの公開APIから保存したファイルを置く。日付は2026年12月25日に保存した時点のもの。
#   https://rubygems.org/api/v1/gems/icalendar.json          → icalendar.gem.json
#   https://rubygems.org/api/v1/versions/icalendar.json      → icalendar.versions.json
#   https://rubygems.org/api/v1/gems/icalendar/owners.json   → icalendar.owners.json
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
ruby -rbundler "$here/record.rb" > "$here/result.json"
mv "$here/result.json" "$here/records.json"
