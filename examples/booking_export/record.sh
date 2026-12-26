#!/usr/bin/env bash
# 使い捨てのRedisを起動し、CSVの作成とダウンロードを記録する。時間とメモリは bash booking_export/record.sh measure で測る。
set -euo pipefail
exec 9>&- # 順番待ちの枠を、ここで起動するプロセスに引き継がない
export BUNDLE_GEMFILE="$PWD/booking_export/app/Gemfile"
if [[ "${1:-}" == measure ]]; then exec bundle exec ruby booking_export/measure.rb; fi
redis=$(docker run --rm -d --label rails-lab=dev --tmpfs /data -p 127.0.0.1::6379 redis:8)
trap 'docker stop -t 2 "$redis" >/dev/null' EXIT
trap 'exit 130' INT TERM HUP
REDIS_URL="redis://127.0.0.1:$(docker port "$redis" 6379/tcp | cut -d: -f2)/0"
until docker exec "$redis" redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
export REDIS_URL
bundle exec ruby booking_export/record.rb
