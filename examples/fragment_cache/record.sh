#!/usr/bin/env bash
# 使い捨てのRedisを起動し、イベントの一覧をキャッシュした結果と、新旧のバージョンが同じキャッシュを使った結果を記録する。
set -euo pipefail
unset DATABASE_URL RAILS_MASTER_KEY RAILS_CACHE_ID RAILS_APP_VERSION
redis=$(docker run --rm -d --label rails-lab=measure --tmpfs /data -p 127.0.0.1::6379 redis:8)
trap 'docker stop -t 2 "$redis" >/dev/null 2>&1 || true' EXIT
trap 'exit 130' INT TERM HUP
REDIS_URL="redis://127.0.0.1:$(docker port "$redis" 6379/tcp | cut -d: -f2)/0"
until docker exec "$redis" redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
export REDIS_URL BUNDLE_GEMFILE="$PWD/measure_app/Gemfile"
timeout 200 bundle exec rspec fragment_cache/record_spec.rb --format documentation
