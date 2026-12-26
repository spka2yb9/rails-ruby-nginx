#!/usr/bin/env bash
# record.sh が起動したMySQL 8.4のほかに、使い捨てのMySQL 8.0を起動する。
set -euo pipefail
export OLD_CONTAINER=$(docker run --rm -d --tmpfs /var/lib/mysql -p 127.0.0.1::3306 -e MYSQL_ROOT_PASSWORD mysql:8.0.39)
trap 'docker stop "$OLD_CONTAINER" >/dev/null' EXIT
for _ in {1..60}; do
  docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$OLD_CONTAINER" mysql -h 127.0.0.1 -u root -e 'SELECT 1' >/dev/null 2>&1 && break
  sleep 1
done
export OLD_PORT="$(docker port "$OLD_CONTAINER" 3306/tcp | cut -d: -f2)"
bundle exec ruby mysql_upgrade/record.rb
