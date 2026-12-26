#!/usr/bin/env bash
# 第89章の「DBのパスワードを変える」の記録。examples/ で bash record.sh dual_password を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# 前と新しいパスワードで接続を試し、接続できたかだけを残す。パスワードは毎回作る。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
old=$(openssl rand -hex 16) new=$(openssl rand -hex 16)
root() { docker exec -i -e MYSQL_PWD="$LAB_PASSWORD" "$1" mysql -h 127.0.0.1 -u root -N; }
region() { sed -n "/^-- #region $1$/,/^-- #endregion$/p" "$here/switch.sql" | grep -v '^--' | sed "s/新しい値/$new/"; }
# 使い方　try パスワード　接続できれば ok、できなければMySQLのエラーを返す
try() { docker exec -e MYSQL_PWD="$1" "$container" mysql -h 127.0.0.1 -u events -N -e "SELECT 'ok'" 2>&1 | sed "s/'events'@'[^']*'/'events'@'app01'/"; }
both() { jq -n --arg old "$(try "$old" || true)" --arg new "$(try "$new" || true)" '{old: $old, new: $new}'; }
container=$1
echo "CREATE USER 'events'@'%' IDENTIFIED BY '$old'" | root "$container"
before=$(both)
region retain | root "$container"; retained=$(both)
# 前のパスワードで接続したまま、そのパスワードを使えなくする。接続したままのコネクションで、もう一度SQLを実行する
connected=$(mktemp); trap 'rm -f "$connected"' EXIT
docker exec -e MYSQL_PWD="$old" "$container" mysql -h 127.0.0.1 -u events -N -e "DO SLEEP(4); SELECT 'ok'" > "$connected" 2>&1 & waiting=$!
sleep 1; region discard | root "$container"; discarded=$(both); wait "$waiting"
version=$(echo 'SELECT VERSION()' | root "$container")
jq -n --arg version "$version" --argjson before "$before" --argjson retained "$retained" --argjson discarded "$discarded" --arg connected "$(cat "$connected")" \
  '{version: $version, before: $before, retained: $retained, discarded: $discarded, connected: $connected}' > "$here/records.json"
