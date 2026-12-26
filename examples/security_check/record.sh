#!/usr/bin/env bash
# 第53章の記録。examples/ で bash record.sh security_check を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# PARTS に名前を渡すと、その部分だけを試して結果を表示する。証明書、ログ、アプリのコピーは一時ディレクトリに置き、最後に削除する。
# リクエストの送信先は、ここで起動したサーバーだけにする。パスワードとトークンは毎回作り、記録に残さない。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
source "$here/../waiting_tools/tools.sh"
trap 'stop_puma; [[ -z "${LOGS:-}" ]] || cp "$work"/*.log "$LOGS/"; rm -rf "$work"' EXIT
export BUNDLE_GEMFILE="$here/Gemfile" APP_ROOT="$work/app" RAILS_LOG_FILE="$work/rails.log" CSP_REPORTS="$work/csp_reports"
export DATABASE_URL="mysql2://recorder:$LAB_PASSWORD@127.0.0.1:$LAB_PORT/rails_lab_recording"
export LAB_LOGIN LAB_TOKEN PUMA_PORT
LAB_LOGIN=$(openssl rand -hex 16) LAB_TOKEN=$(openssl rand -hex 24)
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=events.example.com \
  -addext 'subjectAltName=DNS:events.example.com,DNS:kouza.example.org,DNS:photos.example.org,IP:127.0.0.1' \
  -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
export CURL_CA_BUNDLE="$work/cert.pem"

# prepare <CSPの設定> [上に重ねるディレクトリ…]　CSPの設定は none、report、strict、nonce のどれか。
prepare() {
  rm -rf "$work/app"; cp -r "$here/site" "$work/app"
  [[ $1 == nonce ]] || cp "$here/csp/$1.rb" "$work/app/config/initializers/content_security_policy.rb"
  local from
  for from in "${@:2}"; do cp -r "$here/$from/." "$work/app/"; done
  tidy
}
# 本文に載せる範囲を示すコメントを取り除き、行番号を読者のアプリに合わせる。
tidy() { find "$work/app" -name '*.rb' -exec sed -i '/^ *#\(end\)\?region/d' {} +; }
boot() {
  : >"$CSP_REPORTS"
  PUMA_PORT=$(ruby -rsocket -e 'puts TCPServer.new("127.0.0.1", 0).addr[1]')
  PUMA_READY="https://127.0.0.1:$PUMA_PORT/_test/ready" start_puma "$work/puma.log" -e production -t 5:5 \
    -b "ssl://127.0.0.1:$PUMA_PORT?key=$work/key.pem&cert=$work/cert.pem" "$here/config.ru"
}
# chrome <操作> <結果の名前>
chrome() { boot; node "$here/$1.mjs" >"$work/$2.json"; stop_puma; }
# output <結果の名前> <コマンド…>　アプリのディレクトリで実行し、出力と終了ステータスを残す。実行した日時、時間、マシンのパスは除く。
output() {
  local name=$1 status=0; shift
  (cd "$work/app" && "$@") >"$work/output" 2>&1 || status=$?
  sed -i -E '/^(Application Path|Scan Date|Duration|Checks Run|Finished in)/d' "$work/output"
  jq -Rs --argjson status "$status" '{output: ., status: $status}' "$work/output" >"$work/$name.json"
}

reports() {
  prepare none before; bundle exec ruby "$here/reports.rb" >"$work/reports_before.json"
  prepare none; bundle exec ruby "$here/reports.rb" >"$work/reports_after.json"
  prepare none csrf; bundle exec ruby "$here/reports.rb" api >"$work/reports_csrf.json"
}
redirects() {
  prepare none before; chrome redirect redirect_allow
  cp "$here/logins/prefix.rb" "$work/app/app/controllers/logins_controller.rb"; tidy; chrome redirect redirect_prefix
  prepare none; chrome redirect redirect_url_from
}
fetches() { CERT="$work/cert.pem" KEY="$work/key.pem" SSL_CERT_FILE="$work/cert.pem" unshare -Urnm bash "$here/network.sh" "$work" >"$work/fetch.json"; }
policies() {
  local way
  for way in none report strict nonce; do
    prepare "$way"; cp "$here/before/app/javascript/names.js" "$work/app/app/javascript/"; chrome csp "csp_$way"
  done
}
frames() {
  prepare none; chrome frame frame_default
  cp "$here/frames/removed.rb" "$work/app/config/initializers/frames.rb"; chrome frame frame_removed
  cp "$here/frames/none.rb" "$work/app/config/initializers/frames.rb"; chrome frame frame_none
  prepare none frames/partner; chrome frame frame_partner
}
scan() { cp "$here"/Gemfile* "$work/app/"; output "scan_$1" bundle exec brakeman --no-pager -q "${@:2}"; }
scans() {
  prepare nonce before; rm -f "$work/app/config/brakeman.ignore"; scan before; scan scope -E UnscopedFind
  prepare nonce; rm -f "$work/app/config/brakeman.ignore"; scan after -E UnscopedFind
  prepare nonce; scan ignored -E UnscopedFind
  sed -i 's/"note": ".*"/"note": ""/' "$work/app/config/brakeman.ignore"; scan no_note -E UnscopedFind --ensure-ignore-notes
}
access() {
  local rspec=(env RAILS_ENV=test bundle exec rspec -I "$here" --no-color --format documentation spec/requests/access_spec.rb)
  prepare nonce before; output access_before "${rspec[@]}"
  prepare nonce; output access_after "${rspec[@]}"
  prepare nonce unlisted; output access_unlisted "${rspec[@]}"
}
history() { bash "$here/history.sh" "$work/repository" >"$work/history.json"; }

prepare none; bundle exec ruby "$here/seed.rb"
for part in ${PARTS:-reports redirects fetches policies frames scans access history}; do "$part"; done
bundle exec ruby -rrails -rpuma/const -rbrakeman/version -rrspec/rails/version \
  -e 'puts JSON.generate(ruby: RUBY_VERSION, rails: Rails.version, puma: Puma::Const::VERSION, brakeman: Brakeman::Version, rspec_rails: RSpec::Rails::Version::STRING)' >"$work/versions.json"
# 部分ごとの結果を、ファイル名をキーにして1つにまとめる。
jq -n '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr(".json")), value: .}] | sort_by(.key) | from_entries' "$work"/*.json >"$work/all"
if [[ -z "${PARTS:-}" ]]; then cp "$work/all" "$here/records.json"; else cat "$work/all"; fi
