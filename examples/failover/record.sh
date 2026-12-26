#!/usr/bin/env bash
# record.sh failover から呼び出す。渡されたMySQLを db01 とし、同じテーブルを持つ db02 を追加で起動する。
set -eEuo pipefail
trap 'echo "記録を中断しました。failover/record.sh の $LINENO 行目を確認してください。" >&2' ERR
here=$(cd "$(dirname "$0")" && pwd)
export BUNDLE_GEMFILE="$here/../waiting_tools/Gemfile" MYSQL_ROOT_PASSWORD="$LAB_PASSWORD" MYSQL_PWD="$LAB_PASSWORD" LAB_WORK
LAB_WORK=$(mktemp -d)
DB02=$(docker run --rm -d --tmpfs /var/lib/mysql -p 127.0.0.1::3306 -e MYSQL_ROOT_PASSWORD -e MYSQL_DATABASE=rails_lab_recording \
  -e MYSQL_USER=recorder -e MYSQL_PASSWORD -e MYSQL_INITDB_SKIP_TZINFO=1 mysql:8.4 --server-id=2 --innodb-buffer-pool-size=64M \
  --innodb-redo-log-capacity=16M --performance-schema=OFF)
trap 'docker stop -t 2 "$DB02" >/dev/null 2>&1; rm -rf -- "$LAB_WORK"' EXIT
for attempt in {1..60}; do
  docker exec -e MYSQL_PWD "$DB02" mysql -h 127.0.0.1 -urecorder rails_lab_recording -e 'SELECT 1' >/dev/null 2>&1 && break
  sleep 0.5
done
export DB02_PORT="$(docker port "$DB02" 3306/tcp | cut -d: -f2)"
for port in "$LAB_PORT" "$DB02_PORT"; do LAB_PORT=$port bundle exec ruby "$here/../route/seed.rb"; done
bundle exec ruby "$here/record.rb" "${@:2}" > "$LAB_WORK/records.json"
cp "$LAB_WORK/records.json" "$here/records.json"
