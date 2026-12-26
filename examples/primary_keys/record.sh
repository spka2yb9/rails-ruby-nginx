#!/usr/bin/env bash
# バッファプールより大きいテーブルを作れるように、メモリの上限を64MBにしたMySQLをもう1台起動する。
set -euo pipefail
small=$(MYSQL_ROOT_PASSWORD="$LAB_PASSWORD" docker run --rm -d --label rails-lab=dev --tmpfs /var/lib/mysql \
  -p 127.0.0.1::3306 -e MYSQL_ROOT_PASSWORD -e MYSQL_DATABASE=rails_lab_recording -e MYSQL_INITDB_SKIP_TZINFO=1 \
  mysql:8.4 --innodb-buffer-pool-size=64M)
trap 'docker stop -t 2 "$small" >/dev/null 2>&1 || true' EXIT
trap 'exit 130' INT TERM HUP
for attempt in {1..60}; do
  docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$small" mysql -h 127.0.0.1 -uroot -e 'SELECT 1' >/dev/null 2>&1 && break
  sleep 0.5
done
export LAB_PORT="$(docker port "$small" 3306/tcp | cut -d: -f2)"
timeout 170 bundle exec ruby primary_keys/record.rb
