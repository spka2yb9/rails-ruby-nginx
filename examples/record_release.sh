#!/usr/bin/env bash
# record.sh release から呼び出す。デプロイ先と復元先に、別々の使い捨てのMySQLを使う。
set -eEuo pipefail
trap 'echo "実行結果の記録を中断しました。record_release.sh の $LINENO 行目を確認してください。" >&2' ERR
: "${LAB_PORT:?bash record.sh release を実行してください}" "${LAB_PASSWORD:?}" "${1:?}"
source_db="$1"
examples=$(pwd)
source "$examples/record_https.sh"
unset DATABASE_URL BUNDLE_GEMFILE RAILS_MASTER_KEY WEB_CONCURRENCY PORT RECEIPT_LABEL
work=$(mktemp -d)
server=''
restore_db=''
stop_puma() {
  if [[ -n "$server" ]]; then
    kill -TERM "$server" 2>/dev/null || true
    wait "$server" || [[ $? == 143 ]]
    server=''
  fi
}
cleanup() {
  stop_nginx
  stop_puma || true
  if [[ -n "$restore_db" ]]; then docker stop "$restore_db" >/dev/null; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
[[ -z "$(ss -Hltn 'sport = :8443 or sport = :9292')" ]] ||
  { echo '8443番ポートか9292番ポートが、ほかのプロセスで使われています。' >&2; exit 1; }
cd "$work"
touch .events-lab
export LAB_ROOT="$work"
rails _8.1.2_ new source --database=mysql --minimal --skip-bundle --skip-git > create.log
cd source
cat > Gemfile <<'RUBY'
source "https://rubygems.org"
ruby "3.4.8"
gem "rails", "8.1.2"
gem "mysql2", "0.5.7"
gem "propshaft", "1.3.1"
gem "puma", "7.2.0"
gem "capistrano", "3.20.0", require: false
RUBY
bundle install --local > ../install.log
mkdir -p config/deploy db/migrate
cp "$examples/release/Capfile" .
cp "$examples/release/deploy.rb" config/
echo 'server "127.0.0.1", roles: %w[app web db]' > config/deploy/staging.rb
cat > config/environments/staging.rb <<'RUBY'
Rails.application.configure do
  config.eager_load = false
  config.consider_all_requests_local = false
  config.log_tags = [:request_id]
  config.log_level = :info
end
RUBY
cat > config/database.yml <<'YML'
staging:
  adapter: mysql2
  host: 127.0.0.1
  port: <%= ENV.fetch("LAB_PORT") %>
  database: events_staging
  username: recorder
  password: <%= ENV.fetch("LAB_PASSWORD") %>
YML
cat > config/puma.rb <<'RUBY'
workers 0
bind "tcp://127.0.0.1:9292"
RUBY
cat > db/migrate/20261221090000_create_events.rb <<'RUBY'
class CreateEvents < ActiveRecord::Migration[8.1]
  def change
    create_table :events do |t|
      t.string :name, null: false
    end
    create_table :reservations do |t|
      t.references :event, null: false, foreign_key: true
      t.string :name, null: false
    end
  end
end
RUBY
echo 'class Event < ApplicationRecord; end' > app/models/event.rb
echo 'class Reservation < ApplicationRecord; end' > app/models/reservation.rb
cat > db/seeds.rb <<'RUBY'
Event.create!(id: 7, name: "天体観測会")
Reservation.create!(event_id: 7, name: "サンプル")
RUBY
cat > config/routes.rb <<'RUBY'
Rails.application.routes.draw do
  get "/events/:id", to: "events#show"
  post "/events/:event_id/reservations", to: "reservations#create"
  get "/reservations/:id", to: "reservations#show"
end
RUBY
cat > app/controllers/application_controller.rb <<'RUBY'
class ApplicationController < ActionController::Base
  before_action { response.set_header("X-Events-Release", Rails.configuration.x.release) }
end
RUBY
cat > config/initializers/release.rb <<'RUBY'
revision = Rails.root.join("REVISION")
Rails.configuration.x.release = revision.exist? ? revision.read.strip : "-"
RUBY
cat > app/controllers/events_controller.rb <<'RUBY'
class EventsController < ApplicationController
  def show
    response.set_header("X-CSRF-Token", form_authenticity_token)
    render plain: Event.find(params[:id]).name
  end
end
RUBY
sed 's/ENV.fetch("RECEIPT_LABEL")/"予約番号"/' "$examples/release/reservations_controller.rb" > app/controllers/reservations_controller.rb
echo '.events { color: navy; }' > app/assets/stylesheets/events.css
export RAILS_ENV=staging
SECRET_KEY_BASE=$(openssl rand -hex 64)
export SECRET_KEY_BASE
cd "$work"
deploy() {
  (cd source && LAB_VERSION="$1" bundle exec cap staging "$2")
}
start_puma() {
  (cd events/current && exec bundle exec puma -C config/puma.rb) >puma.log 2>&1 &
  server=$!
  for attempt in {1..60}; do
    if ! kill -0 "$server" 2>/dev/null; then break; fi
    if ss -Hltnp 'sport = :9292' | grep -Fq "pid=$server,"; then return; fi
    sleep 0.3
  done
  tail -12 puma.log >&2
  exit 1
}
request() {
  local id=$1 path=$2
  shift 2
  curl -q --noproxy '*' --max-time 15 --cacert cert.pem --resolve events.test:8443:127.0.0.1 \
    -sS -c cookies -b cookies -H "X-Request-Id: $id" -D "$id.headers" -o "$id.body" \
    -w '%{time_total}' "$@" "https://events.test:8443$path" > "$id.time"
}
mysql_on() {
  docker exec -i -e MYSQL_PWD="$LAB_PASSWORD" "$1" mysql --default-character-set=utf8mb4 -h 127.0.0.1 -u recorder -N -B "$2"
}
sql='SELECT id, event_id FROM reservations ORDER BY id;'
deploy v1 deploy:check
[[ -d events/shared/log && ! -e events/current ]]
deploy v1 deploy
[[ "$(cat events/current/REVISION)" = v1 && -L events/current/log ]]
readlink -f events/current > initial.path
# 第23章と同じ作業ディレクトリでは、Gemfile が見つからない。
if (cd events && bundle exec puma -C config/puma.rb) >wrong-cwd 2>&1; then exit 1; else [[ $? = 10 ]]; fi
mkdir -p logs tmp
sed 's@root public;@root events/current/public;@' "$examples/events.nginx.conf" > nginx.conf
prepare_nginx
start_nginx
asset=$(basename events/current/public/assets/events-*.css)
request static "/assets/$asset"
request before /events/7
start_puma
request first /events/7
# データを書き換える前にバックアップを取り、外部と通信しない別のMySQLに復元する。
echo "$sql" | mysql_on "$source_db" events_staging > original.rows
echo "SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA='events_staging' AND TABLE_NAME='reservations';" |
  mysql_on "$source_db" events_staging | grep -Fxq 'InnoDB'
docker exec -e MYSQL_PWD="$LAB_PASSWORD" "$source_db" mysqldump -h 127.0.0.1 -u recorder \
  --default-character-set=utf8mb4 --single-transaction --no-tablespaces --set-gtid-purged=OFF events_staging > backup.sql
if grep -Eiq '^[[:space:]]*(USE[[:space:]]|CREATE[[:space:]]+DATABASE[[:space:]])' backup.sql; then
  echo 'バックアップに復元先のデータベースを指定するSQLが含まれているので、中止します。' >&2
  exit 1
fi
restore_db=$(docker run --rm --network none -d -e MYSQL_RANDOM_ROOT_PASSWORD=yes \
  -e MYSQL_USER=recorder -e MYSQL_PASSWORD -e MYSQL_DATABASE=events_restore mysql:8.4)
for attempt in {1..60}; do
  if echo 'SELECT 1' | mysql_on "$restore_db" events_restore >/dev/null 2>&1; then break; fi
  sleep 1
done
mysql_on "$restore_db" events_restore < backup.sql
echo "$sql" | mysql_on "$restore_db" events_restore > restored.rows
cmp original.rows restored.rows
event_query='SELECT name FROM events WHERE id = 7;'
echo "$event_query" | mysql_on "$source_db" events_staging > original.event
echo "$event_query" | mysql_on "$restore_db" events_restore > restored.event
cmp original.event restored.event
grep -Fxq '天体観測会' restored.event
# v2で変更するのは完了画面の見出しだけ。テーブルの構造は変えない。
cp "$examples/release/reservations_controller.rb" source/app/controllers/
deploy v2 deploy
[[ "$(cat events/current/REVISION)" = v2 && ! -e events/current/config/master.key ]]
readlink -f events/current > second.path
request stale /events/7
stop_puma
export RECEIPT_LABEL='受付番号'
start_puma
request second /events/7
token=$(awk 'tolower($1)=="x-csrf-token:" {print $2}' second.headers | tr -d '\r')
[[ -n "$token" ]]
request save /events/7/reservations -H "X-CSRF-Token: $token" --data-urlencode 'reservation[name]=動作確認'
request receipt /reservations/2
echo "$sql" | mysql_on "$source_db" events_staging > saved.rows
# 見出しの環境変数がないv2で、同じ予約をもう一度開く。POSTは再送しない。
stop_puma
unset RECEIPT_LABEL
start_puma
request missing /events/7
request failed /reservations/2
if grep -Fq RECEIPT_LABEL failed.body; then
  echo 'ブラウザに返すレスポンスに、環境変数の名前が含まれています。' >&2
  exit 1
fi
# 環境変数があるときとないときに同じテストを実行し、想定したテストだけが失敗することを確認する。
check_response() {
  BUNDLE_GEMFILE="$examples/Gemfile" LAB_RECEIPT="$1" bundle exec rspec "$examples/release/receipt_spec.rb" --no-color --format documentation
}
check_response receipt > success.spec
if check_response failed > failure.spec; then exit 1; else [[ $? == 1 ]]; fi
grep -Fq 'expected: 200' failure.spec
grep -Fq 'got: 500' failure.spec
# サーバーは1台なので受付を止めることになる。ロールバックで削除されるバージョンのPumaを、先に停止する。
stop_puma
deploy v2 deploy:rollback
[[ "$(cat events/current/REVISION)" = v1 && "$(readlink -f events/current)" = "$(cat initial.path)" ]]
[[ ! -e "$(cat second.path)" && -f "events/rolled-back-release-$(basename "$(cat second.path)").tar.gz" ]]
request pending /events/7
start_puma
request back /events/7
request recovered /reservations/2
echo "$sql" | mysql_on "$source_db" events_staging > recovered.rows
echo "$sql" | mysql_on "$restore_db" events_restore > after.rows
cmp saved.rows recovered.rows
cmp original.rows after.rows
stop_puma
stop_nginx
ruby "$examples/release/collect.rb" > result.json
cp result.json "$examples/release_records.json"
cat result.json
