#!/usr/bin/env bash
# 同じ仕様変更を3つの構成に加えた結果と、サービス間の連携が途中で失敗した結果を記録する。
set -euo pipefail
export BUNDLE_GEMFILE="$PWD/boundaries/Gemfile"
docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$1" mysql -h127.0.0.1 -uroot -e \
  "CREATE DATABASE rails_lab_billing; GRANT ALL ON rails_lab_billing.* TO 'recorder'@'%'"
RAILS_ENV=test bundle exec ruby boundaries/record.rb
