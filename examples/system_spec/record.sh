#!/usr/bin/env bash
# 申し込みの画面をChromeで操作するテストを、確認の書き方とサーバーの処理時間を変えて10回ずつ実行する。
# 続けて、画面が正しく動かないアプリを作り、リクエストスペックとシステムスペックの結果を比べる。
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
scripts=$here/../page_script
export BUNDLE_GEMFILE="$here/Gemfile" RAILS_ENV=test SE_AVOID_STATS=true
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export ROWS_FILE="$work/rows.jsonl"
bundle exec ruby setup.rb

# app <名前> <JavaScriptのあるディレクトリ> [差分…]
app() {
  cp -r project "$work/$1"
  mkdir -p "$work/$1/public"
  cp "$scripts/$2/app/javascript/entry.js" "$work/$1/public/"
  local change
  for change in "${@:3}"; do sed 's#app/javascript/#public/#' "changes/$change.diff" | patch -s -d "$work/$1" -p1; done
}
app before page
app params page params
app script page params script
app no_token before/v1
app no_token_default before/v1 unprotected
app page_default page unprotected

for speed in fast:0 busy:0.5..1.5 slow:2.5; do
  log="$work/${speed%%:*}.log"
  (cd "$work/before" && SPEED="${speed%%:*}" SERVER_SECONDS="${speed#*:}" timeout 200 \
    bundle exec rspec --order defined "$here/repeat_spec.rb" > "$log" 2>&1) || true
  grep -E '^[0-9]+ examples, [0-9]+ failures$' "$log" || { tail -n 40 "$log"; exit 1; }
done
for name in before params script no_token no_token_default page_default; do
  for kind in requests/booking system/booking_text; do
    (cd "$work/$name" && CONSOLE_FILE="$work/$name-console.txt" timeout 60 \
      bundle exec rspec -I spec -r "$here/console.rb" "spec/${kind}_spec.rb" > "$work/$name-${kind%%/*}.txt" 2>&1) || true
  done
done
bundle exec ruby report.rb "$work"
