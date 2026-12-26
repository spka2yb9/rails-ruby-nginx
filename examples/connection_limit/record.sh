#!/usr/bin/env bash
# 第66章「上限に達したMySQLを調べる」の記録。bash connection_limit/record.sh で直接実行する。
# 上限を60本にしたMySQLへ、サーバー3台の代わりのコンテナから20本ずつコネクションを開き、接続元ごとに数える。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
name=rails-lab-limit-$$
MYSQL_PWD=$(openssl rand -hex 18); export MYSQL_PWD
trap 'docker rm -f "$name"-{db,app01,app02,job01} >/dev/null 2>&1 || true; docker network rm "$name" >/dev/null' EXIT
docker network create --subnet 10.0.1.0/24 "$name" >/dev/null
docker run -d --rm --name "$name-db" --network "$name" --ip 10.0.1.5 --tmpfs /var/lib/mysql \
  -e MYSQL_ROOT_PASSWORD="$MYSQL_PWD" mysql:8.4 --max-connections=60 >/dev/null
# sql <ユーザー> <SQL>
sql() { docker exec -i -e MYSQL_PWD "$name-db" mysql -h10.0.1.5 -u"$1" -Br -e "$2"; }
for _ in {1..60}; do sql root 'SELECT 1' >/dev/null 2>&1 && break; sleep 0.5; done
sql root "CREATE USER app IDENTIFIED BY '$MYSQL_PWD'; CREATE USER operator IDENTIFIED BY '$MYSQL_PWD'; GRANT PROCESS ON *.* TO operator"
# open <サーバーの名前> <IPアドレス>　20本のコネクションを、何も実行していない状態で開いたままにする。
open() {
  docker run -d --rm --name "$name-$1" --network "$name" --ip "$2" -e MYSQL_PWD mysql:8.4 \
    bash -c 'hold() { until mysql -h10.0.1.5 -uapp < <(echo "SELECT 1;"; exec sleep 120) >/dev/null 2>&1; do sleep 0.3; done; }; for _ in {1..20}; do hold & done; wait' >/dev/null
}
open app01 10.0.1.11; open app02 10.0.1.12; open job01 10.0.1.21
for _ in {1..60}; do [[ $(sql root 'SELECT COUNT(*) FROM information_schema.processlist WHERE user="app"' | tail -1) == 60 ]] && break; sleep 0.5; done
refused=$(sql operator 'SELECT 1' 2>&1 || true)
counts=$(sql root "$(cat "$here/count.sql")")
# performance_schema.processlist でも、アプリの本数が同じになることを確かめる（MySQLの内部のスレッドは1行多い）。
diff <(grep ^app <<<"$counts") <(sql root "$(sed 's/information_schema/performance_schema/' "$here/count.sql")" | grep ^app)
docker rm -f "$name-job01" >/dev/null; sleep 1
after=$(sql operator "$(cat "$here/count.sql")")
rows() { jq -Rn '[inputs | split("\t")] | .[0] as $head | .[1:] | map([$head, .] | transpose | map({(.[0]): .[1]}) | add)'; }
jq -n --arg refused "$refused" --argjson full "$(rows <<<"$counts")" --argjson after "$(rows <<<"$after")" \
  '{limit: 60, refused: $refused, full: $full, after: $after}' >"$here/records.json"
