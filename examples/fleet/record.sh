#!/usr/bin/env bash
# record.sh fleet から呼び出す。3台のPumaを1台ずつ更新し、リクエストの転送先、ヘルスチェック、処理中のリクエストを記録する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/rollout/Gemfile"
exec bundle exec ruby fleet/record.rb
