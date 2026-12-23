#!/usr/bin/env bash
# 1件ずつなら成功し、全件では失敗するテストを、条件を変えて実行する。引数はMySQLのコンテナ。
# 2つの実行でデータベースを分ける例のために、空のデータベースを1つ追加する。
set -euo pipefail
docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$1" mysql -h 127.0.0.1 -uroot -e \
  "CREATE DATABASE rails_lab_recording2; GRANT ALL ON rails_lab_recording2.* TO 'recorder'@'%'"
export BUNDLE_GEMFILE="$PWD/flaky/Gemfile" RAILS_ENV=test
bundle exec ruby -r ./intake/setup -e 'db.tables.each { |t| db.execute("CREATE TABLE rails_lab_recording2.#{t} LIKE #{t}") }'
bundle exec ruby test_runs/record.rb
