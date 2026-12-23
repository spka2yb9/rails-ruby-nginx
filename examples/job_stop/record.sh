#!/usr/bin/env bash
# record.sh job_stop から呼び出す。Sidekiqにシグナルを送り、実行中のジョブがどうなるかを記録する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/rollout/Gemfile"
exec bundle exec ruby job_stop/record.rb
