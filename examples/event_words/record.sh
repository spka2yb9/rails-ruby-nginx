#!/usr/bin/env bash
# ngram_token_size は起動するときにだけ指定できるので、設定を変えて再起動するMySQLをもう1台起動する。
set -euo pipefail
export MYSQL_CONTAINER="${1:-$MYSQL_CONTAINER}"
second=$(MYSQL_ROOT_PASSWORD="$LAB_PASSWORD" docker run --rm -d --label rails-lab=dev \
  -p 127.0.0.1::3306 -e MYSQL_ROOT_PASSWORD -e MYSQL_INITDB_SKIP_TZINFO=1 mysql:8.4 ${MYSQL_FLAGS:-})
trap 'docker stop -t 5 "$second" >/dev/null 2>&1 || true' EXIT
trap 'exit 130' INT TERM HUP
SECOND_MYSQL="$second" timeout 170 bundle exec ruby event_words/record.rb
