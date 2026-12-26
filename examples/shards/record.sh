#!/usr/bin/env bash
# 渡されたMySQLを1台目、追加で起動するMySQLを2台目のシャードにする。
set -euo pipefail
second=$(MYSQL_ROOT_PASSWORD="$LAB_PASSWORD" docker run --rm -d --label rails-lab=dev --tmpfs /var/lib/mysql \
  -p 127.0.0.1::3306 -e MYSQL_ROOT_PASSWORD -e MYSQL_INITDB_SKIP_TZINFO=1 mysql:8.4 \
  --innodb-buffer-pool-size=64M --innodb-redo-log-capacity=16M --performance-schema=OFF --skip-log-bin)
trap 'docker stop -t 2 "$second" >/dev/null 2>&1 || true' EXIT
trap 'exit 130' INT TERM HUP
for attempt in {1..60}; do
  docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$second" mysql -h 127.0.0.1 -uroot -e 'SELECT 1' >/dev/null 2>&1 && break
  sleep 0.5
done
export SECOND_PORT="$(docker port "$second" 3306/tcp | cut -d: -f2)"
timeout 60 bundle exec ruby shards/record.rb
