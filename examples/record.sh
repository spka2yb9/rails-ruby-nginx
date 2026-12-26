#!/usr/bin/env bash
# このスクリプトが起動した使い捨てのMySQLだけを使う。データはメモリ上に置き、終了時に消える。
set -euo pipefail
cd "$(dirname "$0")"
# 引数は下の名前か、record.sh または record_spec.rb があるディレクトリの名前。
case "${1:-spec}" in
  spec|boot|members|server|proxy|release|methods) ;;
  *) if [[ ! "$1" =~ ^[a-z_]+$ || ! ( -f "$1/record.sh" || -f "$1/record_spec.rb" ) ]]; then
       echo '使い方　bash record.sh [spec|boot|members|server|proxy|release|methods|実行記録のディレクトリ名]' >&2; exit 2
     fi ;;
esac
database=rails_lab_recording
if [[ "${1:-}" =~ ^(server|proxy|release)$ ]]; then database=events_staging; fi
export LAB_PASSWORD="$(openssl rand -hex 18)"
export MYSQL_PASSWORD="$LAB_PASSWORD" MYSQL_ROOT_PASSWORD="$LAB_PASSWORD"
container=$(docker run --rm -d --tmpfs /var/lib/mysql -p 127.0.0.1::3306 \
  -e MYSQL_ROOT_PASSWORD -e MYSQL_DATABASE="$database" \
  -e MYSQL_USER=recorder -e MYSQL_PASSWORD mysql:8.4 ${MYSQL_FLAGS:-})
trap 'docker stop "$container" >/dev/null' EXIT
# 起動の直後は、割り当てられたポートをまだ取得できないことがある。
for attempt in {1..10}; do
  LAB_PORT="$(docker port "$container" 3306/tcp 2>/dev/null | cut -d: -f2 || true)"
  [[ -n "$LAB_PORT" ]] && break
  sleep 0.5
done
export LAB_PORT="${LAB_PORT:?記録用のMySQLのポートを取得できませんでした}"
for attempt in {1..60}; do
  if docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$container" mysql -h 127.0.0.1 \
      -u recorder "$database" -e 'SELECT 1' >/dev/null 2>&1 && (exec 3<>"/dev/tcp/127.0.0.1/$LAB_PORT") 2>/dev/null; then
    if [[ "${1:-spec}" == boot ]]; then
      bash record_boot.sh
    elif [[ "${1:-spec}" == members ]]; then
      RAILS_ENV=test bundle exec rspec member_spec.rb --format documentation
    elif [[ "${1:-spec}" == methods ]]; then
      RAILS_ENV=test bundle exec rspec runtime/record_methods_spec.rb --format documentation
    elif [[ "${1:-spec}" == release ]]; then
      bash record_release.sh "$container"
    elif [[ "${1:-spec}" =~ ^(server|proxy)$ ]]; then
      bash record_server.sh "$1"
    elif [[ "${1:-spec}" == spec ]]; then
      bundle exec rspec record_spec.rb --format documentation
    elif [[ -f "$1/record.sh" ]]; then
      bash "$1/record.sh" "$container"
    else
      RAILS_ENV=test bundle exec rspec "$1/record_spec.rb" --format documentation
    fi
    exit 0
  fi
  sleep 1
done
echo "記録用のMySQLが60秒以内に起動しませんでした。" >&2
exit 1
