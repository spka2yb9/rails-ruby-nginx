#!/usr/bin/env bash
# 使い捨てのRedisとMySQLに同じ値を保存し、読み取る時間を比べる。
set -euo pipefail
redis=$(docker run --rm -d --label rails-lab=measure --tmpfs /data -p 127.0.0.1::6379 redis:8)
trap 'docker stop -t 2 "$redis" >/dev/null 2>&1 || true' EXIT
trap 'exit 130' INT TERM HUP
REDIS_URL="redis://127.0.0.1:$(docker port "$redis" 6379/tcp | cut -d: -f2)/0"
until docker exec "$redis" redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
REDIS_URL="$REDIS_URL" BUNDLE_GEMFILE="$PWD/cache_store/Gemfile" timeout 100 bundle exec ruby cache_store/record.rb
