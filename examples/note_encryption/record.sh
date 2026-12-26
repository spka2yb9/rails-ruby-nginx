#!/usr/bin/env bash
# 第17章「カラムの暗号化」「暗号化の移行と鍵」の記録。examples/ で bash record.sh note_encryption を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export RAILS_ENV=development
for mode in plain encrypted deterministic; do
  bundle exec ruby visit.rb "$mode" >"$work/$mode.json"
  # バックアップのファイルのうち、森さんの予約を書き出した行。
  docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$1" mysqldump -h127.0.0.1 -urecorder --no-tablespaces --default-character-set=utf8mb4 \
    --compact --no-create-info --skip-extended-insert rails_lab_recording reservations | tail -n 1 >"$work/$mode.sql"
done
bundle exec ruby migrate.rb >"$work/migration.json"
ruby -rjson - "$work" >records.json <<'RUBY'
work = ARGV.fetch(0)
modes = %w[plain encrypted deterministic].to_h do |mode|
  [mode, JSON.parse(File.read("#{work}/#{mode}.json")).merge("dump" => File.read("#{work}/#{mode}.sql").chomp)]
end
puts JSON.pretty_generate({modes:, migration: JSON.parse(File.read("#{work}/migration.json"))})
RUBY
