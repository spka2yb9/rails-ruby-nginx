#!/usr/bin/env bash
# 同じ画面を100回と200回開き、処理が終わった後も残っているオブジェクトを、作った行ごとに数える。MySQLは使わない。
set -euo pipefail
cd "$(dirname "$0")"
export BUNDLE_GEMFILE="$PWD/Gemfile"
timeout 60 bundle exec ruby record.rb
