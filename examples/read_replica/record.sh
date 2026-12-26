#!/usr/bin/env bash
# 渡されたMySQLを db01 とし、レプリカの db02 を追加で起動する。
set -euo pipefail
export DB01="${1:-$MYSQL_CONTAINER}" MYSQL_ROOT_PASSWORD="$LAB_PASSWORD" MYSQL_PWD="$LAB_PASSWORD"
address=$(docker inspect -f '{{.NetworkSettings.IPAddress}}' "$DB01")
DB02=$(docker run --rm -d --label rails-lab=dev --tmpfs /var/lib/mysql -p 127.0.0.1::3306 --add-host "db01:$address" \
  -e MYSQL_ROOT_PASSWORD -e MYSQL_INITDB_SKIP_TZINFO=1 mysql:8.4 --server-id=2 --innodb-buffer-pool-size=64M \
  --innodb-redo-log-capacity=16M --performance-schema=OFF --skip-replica-start)
export DB02
trap 'docker stop -t 2 "$DB02" >/dev/null 2>&1 || true' EXIT
trap 'exit 130' INT TERM HUP
for attempt in {1..60}; do
  docker exec -e MYSQL_PWD "$DB02" mysql -h 127.0.0.1 -uroot -e 'SELECT 1' >/dev/null 2>&1 && break
  sleep 0.5
done
export DB02_PORT="$(docker port "$DB02" 3306/tcp | cut -d: -f2)"
export BUNDLE_GEMFILE="$PWD/measure_app/Gemfile"
timeout 60 bundle exec ruby read_replica/record.rb
timeout 150 bundle exec ruby read_replica/record.rb selector
