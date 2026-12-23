#!/usr/bin/env bash
# record.sh boot が用意した一時的なデータベースだけを使う。
set -euo pipefail
: "${LAB_PORT:?bash record.sh boot から実行してください}"
: "${LAB_PASSWORD:?}"
export RAILS_ENV=development
unset DATABASE_URL BUNDLE_GEMFILE RAILS_MASTER_KEY
destination="$(pwd)/boot.txt"
directory="$(mktemp -d)"
cleanup() {
  if [[ -n "${server:-}" ]]; then
    kill "$server" 2>/dev/null || true
    wait "$server" || true
  fi
  rm -rf -- "$directory"
}
trap cleanup EXIT
cd "$directory"
rails _8.1.2_ new night_sky --database=mysql --minimal --skip-bundle --skip-git > create.log
cd night_sky
bundle install --local > ../install.log
cat > config/database.yml <<'YML'
development:
  adapter: mysql2
  host: 127.0.0.1
  port: <%= ENV.fetch("LAB_PORT") %>
  database: rails_lab_recording
  username: recorder
  password: <%= ENV.fetch("LAB_PASSWORD") %>
YML
bin/rails db:prepare
: > ../server.log
bin/rails server -b 127.0.0.1 -p 3197 > ../server.log 2>&1 &
server=$!
for attempt in {1..30}; do
  if ! kill -0 "$server" 2>/dev/null; then
    echo 'Railsを起動できませんでした。3197番ポートとgemのバージョンを確認してください。' >&2
    exit 1
  fi
  if grep -Fq 'Listening on http://127.0.0.1:3197' ../server.log; then
    curl -fsS --max-time 15 http://127.0.0.1:3197/ -o ../welcome.html
    break
  fi
  sleep 1
done
kill "$server"
wait "$server" || true
server=''
cd ..
grep -Fq 'Rails::WelcomeController#index' server.log
grep -Fq 'Rails 8.1.2 application starting in development' server.log
grep -Fq 'Ruby version: ruby 3.4.8 ' server.log
grep -Fq 'Puma version: 7.2.0 ' server.log
grep -Fq 'Completed 200 OK' server.log
# ローカルのパス、プロセスID、接続設定を含まない行だけを残す。
grep -E 'create  (Gemfile|app/controllers/application_controller.rb|app/models/application_record.rb|app/views/layouts/application.html.erb|bin/rails|config/routes.rb|config/database.yml)$' create.log > excerpt.txt
[[ "$(wc -l < excerpt.txt)" -eq 7 ]]
echo >> excerpt.txt
grep -E '^(=> Booting Puma|=> Rails |\* Puma version:|\* Listening on|Completed 200 OK)' server.log |
  sed 's/ *$//' >> excerpt.txt
cp excerpt.txt "$destination"
cat excerpt.txt
