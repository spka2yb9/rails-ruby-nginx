#!/usr/bin/env bash
# record.sh old_server から呼び出す。古い内容が返る状態を4通り作り、操作ごとに、返る内容が新しくなるかを記録する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/rollout/Gemfile"
exec bundle exec ruby old_server/record.rb
