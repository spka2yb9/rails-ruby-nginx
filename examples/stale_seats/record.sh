#!/usr/bin/env bash
# 使い捨てのRedisと、一時ディレクトリのNginxも起動して記録する。
set -euo pipefail
work=$(mktemp -d)
source waiting_tools/tools.sh
prepare_nginx
redis=$(docker run --rm -d --label rails-lab=measure --tmpfs /data -p 127.0.0.1::6379 redis:8)
# 途中で終了すると、Redisが一時停止したままのことがある。
trap 'docker unpause "$redis" >/dev/null 2>&1 || true; docker stop -t 2 "$redis" >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
trap 'exit 130' INT TERM HUP
REDIS_URL="redis://127.0.0.1:$(docker port "$redis" 6379/tcp | cut -d: -f2)/0"
until docker exec "$redis" redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
export REDIS_URL REDIS_CONTAINER="$redis" LAB_WORK="$work" BUNDLE_GEMFILE="$PWD/measure_app/Gemfile"
RAILS_LOG_FILE="$work/logs/production.log" timeout 150 bundle exec ${LAB_RUN:-rspec stale_seats/record_spec.rb --format documentation}
