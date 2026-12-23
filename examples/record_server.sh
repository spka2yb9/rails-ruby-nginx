#!/usr/bin/env bash
# record.sh server（または proxy）が起動した使い捨てのMySQLを使い、一時ディレクトリに作ったRailsアプリの実行結果を記録する。
set -euo pipefail
trap 'echo "実行結果の記録を中断しました。record_server.sh の ${LINENO} 行目を確認してください。" >&2' ERR
: "${LAB_PORT:?bash record.sh server から実行してください}"
: "${LAB_PASSWORD:?}"
unset DATABASE_URL DB_PASSWORD RAILS_MASTER_KEY SECRET_KEY_BASE BUNDLE_GEMFILE PORT WEB_CONCURRENCY
examples="$(pwd)"
directory="$(mktemp -d)"
server=''
cleanup() {
  if [[ -n "$server" ]]; then
    kill -TERM "$server" 2>/dev/null || true
    wait "$server" || true
  fi
  rm -rf -- "$directory"
}
trap cleanup EXIT
cd "$directory"
rails _8.1.2_ new events --database=mysql --minimal --skip-bundle --skip-git > create.log
cd events
cat > Gemfile <<'RUBY'
source "https://rubygems.org"
ruby "3.4.8"
gem "rails", "8.1.2"
gem "mysql2", "0.5.7"
gem "propshaft", "1.3.1"
gem "puma", "7.2.0"
RUBY
# Ruby 3.3.0 がない環境では、バージョンが違う場合の確認だけを省く。
if command -v rbenv >/dev/null && RBENV_VERSION=3.3.0 rbenv which ruby >/dev/null 2>&1; then
  if RBENV_VERSION=3.3.0 bundle check > ../mismatch 2>&1; then exit 1; fi
  grep -F 'Your Ruby version is 3.3.0, but your Gemfile specified 3.4.8' ../mismatch
fi
bundle install --local > ../install.log
bundle check > ../gems
cat > config/environments/staging.rb <<'RUBY'
Rails.application.configure do
  config.eager_load = false
  config.consider_all_requests_local = false
end
RUBY
cat > config/database.yml <<'YML'
staging: &connection
  adapter: mysql2
  host: 127.0.0.1
  port: <%= ENV.fetch("LAB_PORT") %>
  database: <%= ENV.fetch("DB_NAME") %>
  username: recorder
  password: <%= ENV.fetch("DB_PASSWORD") %>
development:
  <<: *connection
YML
mkdir -p db/migrate
cat > db/migrate/20261221090000_create_events.rb <<'RUBY'
class CreateEvents < ActiveRecord::Migration[8.1]
  def change
    create_table :events do |t|
      t.string :name, null: false
    end
  end
end
RUBY
echo 'class Event < ApplicationRecord; end' > app/models/event.rb
echo 'Event.create!(id: 7, name: "天体観測会")' > db/seeds.rb
cat > config/routes.rb <<'RUBY'
Rails.application.routes.draw do
  get "/events/:id", to: "events#show"
end
RUBY
cp "$examples/server_controller.rb" app/controllers/events_controller.rb
cat > config/puma.rb <<'RUBY'
workers 0
bind "tcp://127.0.0.1:9292"
RUBY
export RAILS_ENV=staging DB_NAME=events_staging
probe='puts Rails.env, ActiveRecord::Base.connection_db_config.database'
ruby -e 'puts ENV.key?("DB_PASSWORD")' > ../absent
if bin/rails runner "$probe" > ../missing 2>&1; then exit 1; fi
grep -Fq 'key not found: "DB_PASSWORD"' ../missing
export DB_PASSWORD="$LAB_PASSWORD"
ruby -e 'puts ENV.key?("DB_PASSWORD")' > ../present
RAILS_ENV=development DB_NAME=events_dev bin/rails runner "$probe" > ../local
DB_NAME=events_demo bin/rails runner "$probe" > ../other
bin/rails runner "$probe" > ../target
bin/rails runner '
  method = ActiveRecord::Base.method(:connection_db_config)
  path, line = method.source_location
  puts method.owner, "#{File.basename(path)}:#{line}"
  puts File.readlines(path)[line - 1, 3].map { |s| s.delete_prefix("    ") }
' > ../source
if bin/rails runner 'puts Event.count' > ../no_table 2>&1; then exit 1; fi
grep -Fq "Table 'events_staging.events' doesn't exist" ../no_table
bin/rails db:prepare > ../prepared
bin/rails runner 'puts Event.count' > ../count
bin/rails db:prepare > /dev/null
bin/rails runner 'puts Event.count' | grep -qx 1
# 起動前、起動中、停止後の待ち受けを同じマシンで比べる。接続するのは、ここで起動したアプリだけ。
socket() { ss -Hltnp 'sport = :9292'; }
[[ -z "$(socket)" ]] || { echo "9292番ポートがほかのプロセスで使われています。" >&2; exit 1; }
bundle exec puma -C config/puma.rb > ../puma.log 2>&1 &
server=$!
for attempt in {1..40}; do
  if ! kill -0 "$server" 2>/dev/null; then echo "Pumaが起動しませんでした。" >&2; exit 1; fi
  if grep -Fq 'Listening on http://127.0.0.1:9292' ../puma.log; then break; fi
  sleep 0.5
done
ps -p "$server" -o user,pid,args > ../process
socket > ../socket
grep -Fq "pid=$server," ../socket
grep -Eq "^\* +PID: $server$" ../puma.log
for event in 7 8; do
  curl --noproxy '*' -siS --max-time 10 "http://127.0.0.1:9292/events/$event" > "../response$event"
done
if [[ "${1:-}" == proxy ]]; then bash "$examples/record_proxy.sh"; fi
kill -TERM "$server"
wait "$server" || [[ $? -eq 143 ]]
server=''
[[ -z "$(socket)" ]]
cd ..
ruby -rjson -rbundler - > result.json <<'RUBY'
def marked(file, pattern)
  File.read(file).match(pattern)&.to_s || abort("出力に見つかりませんでした　#{file} #{pattern}")
end
# 確認に使う行のうち、公開してよい文字列だけを記録する。
record = {
  ruby: RUBY_VERSION, rails: Gem::Specification.find_by_name("rails", "8.1.2").version.to_s,
  bundler: Bundler::VERSION, puma: marked("puma.log", /(?<=Puma version: )7\.2\.0/),
  gems: marked("gems", /The Gemfile's dependencies are satisfied/),
  absent: marked("absent", /^false$/), present: marked("present", /^true$/),
  local: marked("local", /development\nevents_dev/),
  source: marked("source", /ActiveRecord::ConnectionHandling\nconnection_handling\.rb:\d+\ndef connection_db_config\n  connection_pool\.db_config\nend/),
  missing: marked("missing", /key not found: "DB_PASSWORD"/),
  other: marked("other", /staging\nevents_demo/),
  target: marked("target", /staging\nevents_staging/),
  noTable: marked("no_table", /Table 'events_staging.events' doesn't exist/),
  prepared: marked("prepared", /CreateEvents: migrated/),
  count: marked("count", /^1$/),
  listen: marked("puma.log", /Listening on http:\/\/127\.0\.0\.1:9292/),
  process: marked("process", %r{puma 7\.2\.0 \(tcp://127\.0\.0\.1:9292\) \[events\]}),
  socket: marked("socket", /(?<=\(\(")[\w.:-]+(?=",pid=)/),
  ok: [marked("response7", /HTTP\/1\.1 200 OK/), marked("response7", /天体観測会/)],
  notFound: [marked("response8", /HTTP\/1\.1 404 Not Found/), marked("response8", /このイベントはありません/)],
  stop: marked("puma.log", /Gracefully stopping, waiting for requests to finish/)
}
puts JSON.pretty_generate(record)
RUBY
cp result.json "$examples/server_records.json"
cat result.json
