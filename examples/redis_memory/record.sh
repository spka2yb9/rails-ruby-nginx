#!/usr/bin/env bash
# 第82章の記録。Redisのメモリを使っているキーを調べるコマンドの出力、キーの一覧を取得する間にほかの接続が待つ時間、
# Rails.cache.clear で消えるキーを調べる。
# MySQLは使わないので、examples/ で bash redis_memory/record.sh と実行する。
set -euo pipefail
cd "$(dirname "$0")/.."
redis=$(docker run --rm -d --label rails-lab=dev --tmpfs /data -p 127.0.0.1::6379 redis:8 redis-server --save '')
trap 'docker stop -t 2 "$redis" >/dev/null' EXIT
trap 'exit 130' INT TERM HUP
until docker exec "$redis" redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
export REDIS_URL="redis://127.0.0.1:$(docker port "$redis" 6379/tcp | cut -d: -f2)/0" REDIS_CONTAINER="$redis" BUNDLE_GEMFILE="$PWD/measure_app/Gemfile"
bundle exec ruby redis_memory/record.rb
