#!/usr/bin/env bash
# sidekiq-cron と solid_queue を使う。gemを別の場所に入れてあるときは、環境変数 BUNDLE_PATH で指定する。
set -euo pipefail
redis=$(docker run --rm -d --label rails-lab=dev --tmpfs /data -p 127.0.0.1::6379 redis:8)
trap 'docker stop -t 2 "$redis" >/dev/null' EXIT
trap 'exit 130' INT TERM HUP
REDIS_URL="redis://127.0.0.1:$(docker port "$redis" 6379/tcp | cut -d: -f2)/0"
until docker exec "$redis" redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
export REDIS_URL BUNDLE_GEMFILE="$PWD/recurring/Gemfile" TZ=UTC
bundle exec ruby recurring/record.rb
