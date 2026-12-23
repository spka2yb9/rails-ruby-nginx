#!/usr/bin/env bash
# record.sh release_dirs から呼び出す。CSSのファイル名、フックの場所、古いリリースの削除を記録する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/rollout/Gemfile"
exec bundle exec ruby release_dirs/record.rb
