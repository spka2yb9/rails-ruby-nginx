#!/usr/bin/env bash
# RailsアプリをPumaで起動し、Chromeで開いて記録する。証明書、ログ、アセットは一時ディレクトリに置き、最後に削除する。
# 使い方　bash record.sh page_script（examples/ で実行）。PARTS に名前を渡すと、その部分だけを試して結果を表示する。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
source "$here/../waiting_tools/tools.sh"
trap 'stop_puma; [[ -z "${DEBUG:-}" ]] || cp "$work"/*.log "$DEBUG/"; rm -rf "$work"' EXIT
export BUNDLE_GEMFILE="$here/Gemfile"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=events.example.com \
  -addext 'subjectAltName=DNS:events.example.com,DNS:kouza.example.org,IP:127.0.0.1' \
  -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
export CURL_CA_BUNDLE="$work/cert.pem"
export CONTROL_SOCKET="$work/control.sock" CONTROL_TOKEN
CONTROL_TOKEN=$(openssl rand -hex 16)
free_port() { ruby -rsocket -e 'puts TCPServer.new("127.0.0.1", 0).addr[1]'; }

# prepare <アプリのディレクトリ> [上に重ねるディレクトリ…]
prepare() {
  rm -rf "$work/app"; mkdir "$work/app"
  local from
  for from in "$@"; do cp -r "$here/$from/." "$work/app/"; done
}
# boot <Pumaのスレッド数>
boot() {
  export APP_ROOT="$work/app" ARRIVALS="$work/arrivals" RAILS_LOG_FILE="$work/rails.log" PUMA_PORT
  : >"$ARRIVALS"; : >>"$RAILS_LOG_FILE"
  PUMA_PORT=$(free_port)
  PUMA_READY="https://127.0.0.1:$PUMA_PORT/_test/ready" start_puma "$work/puma.log" -e production -t "$1" \
    -b "ssl://127.0.0.1:$PUMA_PORT?key=$work/key.pem&cert=$work/cert.pem" \
    --control-url "unix://$work/control.sock" --control-token "$CONTROL_TOKEN" "$here/config.ru"
}
get() { curl -q --noproxy '*' -s --max-time 5 --connect-to "events.example.com:443:127.0.0.1:$PUMA_PORT" "$@"; }
# chrome <操作> <結果の名前> [操作に渡す値]
chrome() { node "$here/$1.mjs" "${@:3}" >"$work/$2.json"; }

# importmapから、名前とファイルの対応だけを取り出す。
pins() { get https://events.example.com/events/7 | sed -n '/type="importmap"/,/<\/script>/p' | sed 's/.*reload">//; s/<\/script>.*//' >"$work/$1.json"; }

loading() {
  prepare page before/first before/only_seats; boot 5:5; chrome loading loading; pins pins_before; stop_puma
  sed -i 's/30_000/15_000/' "$work/app/app/javascript/seats.js"; boot 5:5; pins pins_after; stop_puma
}
v1() { prepare page before/first before/v1; boot 5:5; chrome sending sending_v1; stop_puma; }
v2() { prepare page before/v2; boot 5:5; chrome sending sending_v2; chrome names names_html; stop_puma; }
final() { prepare page; boot 5:5; chrome sending sending_final; chrome names names_text; stop_puma; }
cors() {
  prepare page before/no_cors; boot 5:5; chrome cross cross_none
  get -w '\n%{http_code}' https://events.example.com/events/7/seats | jq -Rs 'split("\n") | {body: .[0], status: .[1]}' >"$work/curl.json"
  stop_puma
  prepare page; boot 5:5; chrome cross cross_read; stop_puma
  prepare page before/cors_write; boot 5:5; chrome cross cross_write; stop_puma
}
updates() { prepare page before/updates; boot 2:2; chrome updates updates; stop_puma; }
# way <作り方>　仕様変更の差分を1つずつ適用して動かし、変更した行を数える。
way() {
  local change
  for change in place full; do
    if [[ $1 == html ]]; then prepare ways/base; else prepare ways/base ways/importmap "ways/$1"; fi
    (cd "$work/app" && git apply "$here/changes/$1_$change.diff")
    (cd "$work" && git apply --numstat "$here/changes/$1_$change.diff") | jq -Rn '[inputs | split("\t") | {file: .[2], added: (.[0] | tonumber), removed: (.[1] | tonumber)}]' >"$work/$1_${change}_lines.json"
    boot 5:5; chrome compare "$1_$change" "$change"; stop_puma
  done
}
html() { way html; }
script() { way script; }
spa() { way spa; }
for part in ${PARTS:-loading v1 v2 final cors updates html script spa}; do "$part"; done
bundle exec ruby -rrails -rpuma/const -e 'puts JSON.generate(ruby: RUBY_VERSION, rails: Rails.version, puma: Puma::Const::VERSION)' >"$work/versions.json"
# 部分ごとの結果を、ファイル名をキーにして1つにまとめる。
jq -n '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr(".json")), value: .}] | sort_by(.key) | from_entries' "$work"/*.json >"$work/all"
if [[ -z "${PARTS:-}" ]]; then cp "$work/all" "$here/records.json"; else cat "$work/all"; fi
