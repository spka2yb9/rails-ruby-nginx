#!/usr/bin/env bash
# 第82章の記録。ジョブが残っているRedisから新しいRedisへ、3つの方法で移す。
# MySQLは使わないので、examples/ で bash redis_move/record.sh と実行する。gemを別の場所に入れてあるときは、環境変数 BUNDLE_PATH で指定する。
set -euo pipefail
cd "$(dirname "$0")/.."
ids=()
trap 'docker stop -t 2 "${ids[@]}" >/dev/null' EXIT
trap 'exit 130' INT TERM HUP
for name in OLD NEW; do
  id=$(docker run --rm -d --label rails-lab=dev --tmpfs /data -p 127.0.0.1::6379 redis:8 redis-server --save '' --maxmemory-policy noeviction)
  ids+=("$id")
  until docker exec "$id" redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
  export "${name}_REDIS=redis://127.0.0.1:$(docker port "$id" 6379/tcp | cut -d: -f2)"
done
# データを複数のサーバーに分けるクラスターモード。1台だけで、すべてのキーを受け持たせる
id=$(docker run --rm -d --label rails-lab=dev --tmpfs /data -p 127.0.0.1::6379 redis:8 redis-server --save '' --cluster-enabled yes)
ids+=("$id")
until docker exec "$id" redis-cli ping >/dev/null 2>&1; do sleep 0.2; done
docker exec "$id" redis-cli cluster addslotsrange 0 16383 >/dev/null
until docker exec "$id" redis-cli cluster info | grep -q cluster_state:ok; do sleep 0.2; done
export CLUSTER_REDIS="redis://127.0.0.1:$(docker port "$id" 6379/tcp | cut -d: -f2)"
export BUNDLE_GEMFILE="$PWD/recurring/Gemfile"
bundle exec ruby redis_move/record.rb
