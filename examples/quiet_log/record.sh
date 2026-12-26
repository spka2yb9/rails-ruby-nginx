#!/usr/bin/env bash
# 第84章の記録。設定を変える前、変えた後、変えてもLoggerの種類が違って効かない場合の3通りで、同じリクエストを送る。
set -euo pipefail
log=$(mktemp -d); trap 'rm -rf "$log"' EXIT
export BUNDLE_GEMFILE="$PWD/measure_app/Gemfile"
for way in none quiet plain; do
  RAILS_LOG_FILE="$log/$way.log" bundle exec ruby quiet_log/requests.rb "$way" >"$log/$way.json"
  docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$1" mysql -u root -e 'DROP DATABASE rails_lab_recording; CREATE DATABASE rails_lab_recording'
done
ruby -rjson -e 'puts JSON.pretty_generate(%w[none quiet plain].to_h { |w| [w, JSON.parse(File.read("#{ARGV[0]}/#{w}.json"))] })' "$log" >quiet_log/records.json
cat quiet_log/records.json
