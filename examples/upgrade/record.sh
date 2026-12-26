#!/usr/bin/env bash
# 設定、Rubyのバージョン、gemのバージョンを1つずつ切り替え、同じ処理の結果を記録する。
# 名札のスクリプトの記録には、rbenvでインストールしたRuby 3.3.0と3.4.13を使う。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/upgrade/Gemfile"
bundle exec ruby upgrade/record.rb
