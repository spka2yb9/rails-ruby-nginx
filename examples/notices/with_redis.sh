#!/usr/bin/env bash
# record.sh が起動した一時的なMySQLに加えて、一時的なRedisを起動し、実行記録を作る。引数は examples の中のディレクトリ名。
set -euo pipefail
redis=$(docker run --rm -d --label rails-lab=dev --tmpfs /data -p 127.0.0.1::6379 redis:8)
trap 'docker stop -t 2 "$redis" >/dev/null' EXIT
trap 'exit 130' INT TERM HUP
REDIS_URL="redis://127.0.0.1:$(docker port "$redis" 6379/tcp | cut -d: -f2)/0"
until docker exec "$redis" redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
export REDIS_URL REDIS_CONTAINER="$redis" BUNDLE_GEMFILE="$PWD/notices/Gemfile" RAILS_ENV=test
bundle exec rspec "$1/record_spec.rb" --format documentation
