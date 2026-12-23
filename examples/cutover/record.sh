#!/usr/bin/env bash
# record.sh cutover から呼び出す。デプロイのタスクの順番とPumaの再起動を記録する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/rollout/Gemfile"
exec bundle exec ruby cutover/record.rb
