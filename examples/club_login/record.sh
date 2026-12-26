#!/usr/bin/env bash
# 第93章の記録。examples/ で bash record.sh club_login を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# PARTS に名前を渡すと、その部分だけを試して結果を表示する。
# 予約サービスと、ツドイの代わりのサーバーを1つのPumaで動かす。証明書、署名の鍵、シークレットは毎回作り、記録に残さない。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export BUNDLE_GEMFILE="$here/Gemfile" APP_ROOT="$work/app"
export DATABASE_URL="mysql2://recorder:$LAB_PASSWORD@127.0.0.1:$LAB_PORT/rails_lab_recording"
export TLS_KEY="$work/key.pem" TLS_CERT="$work/cert.pem" SSL_CERT_FILE="$work/cert.pem"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=events.example.com \
  -addext 'subjectAltName=DNS:events.example.com,DNS:id.tsudoi.example,DNS:events.example.net' \
  -keyout "$TLS_KEY" -out "$TLS_CERT" 2>/dev/null
export TLS_SPKI
TLS_SPKI=$(openssl x509 -in "$TLS_CERT" -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64)
cp -r "$here/site" "$APP_ROOT"
# 本文に載せる範囲を示すコメントを取り除く。
find "$APP_ROOT" -name '*.rb' -exec sed -i '/^ *#\(end\)\?region/d' {} +
bundle exec ruby "$here/record.rb" >"$work/records.json"
if [[ -z "${PARTS:-}" ]]; then cp "$work/records.json" "$here/records.json"; else cat "$work/records.json"; fi
