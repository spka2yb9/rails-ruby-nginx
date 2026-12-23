#!/usr/bin/env bash
# 名簿のインポートを記録する。Active StorageのURLを作らない設定は、別のプロセスで調べる。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/roster_import/Gemfile" RAILS_ENV=test
bundle exec ruby roster_import/record.rb
docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$1" mysql -h 127.0.0.1 -u recorder \
  -e 'DROP DATABASE rails_lab_recording; CREATE DATABASE rails_lab_recording'
DRAW_ROUTES=false bundle exec ruby roster_import/record.rb
