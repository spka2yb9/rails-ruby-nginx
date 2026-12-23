#!/usr/bin/env bash
# record.sh restore_point から呼び出す。渡されたMySQLを db01 とし、db02 と restore01 を追加で起動する。
set -eEuo pipefail
trap 'echo "記録を中断しました。restore_point/record.sh の $LINENO 行目を確認してください。" >&2' ERR
export DB01="${1:-$MYSQL_CONTAINER}" MYSQL_ROOT_PASSWORD="$LAB_PASSWORD" MYSQL_PWD="$LAB_PASSWORD"
export BUNDLE_GEMFILE="$PWD/measure_app/Gemfile"
address=$(docker inspect -f '{{.NetworkSettings.IPAddress}}' "$DB01")
work=$(mktemp -d)
started=()
trap 'docker stop -t 2 "${started[@]}" >/dev/null 2>&1; rm -rf -- "$work"' EXIT
for id in 2 3; do
  started+=("$(docker run --rm -d --tmpfs /var/lib/mysql -p 127.0.0.1::3306 --add-host "db01:$address" -e MYSQL_ROOT_PASSWORD -e MYSQL_INITDB_SKIP_TZINFO=1 \
    mysql:8.4 --server-id=$id --innodb-buffer-pool-size=64M \
    --innodb-redo-log-capacity=16M --performance-schema=OFF --skip-replica-start)")
done
export DB02="${started[0]}" RESTORE01="${started[1]}" LAB_WORK="$work"
for container in "${started[@]}"; do
  for attempt in {1..60}; do
    docker exec -e MYSQL_PWD "$container" mysql -h 127.0.0.1 -uroot -e 'SELECT 1' >/dev/null 2>&1 && break
    sleep 0.5
  done
done
export DB02_PORT=$(docker port "$DB02" 3306/tcp | cut -d: -f2)
bundle exec ruby restore_point/record.rb
