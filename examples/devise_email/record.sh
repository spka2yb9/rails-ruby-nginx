#!/usr/bin/env bash
# 第17章と第54章の「Deviseを使っているアプリ」の記録。examples/ で bash record.sh devise_email を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# メールは送信せず、送信しようとした種類と宛先だけを残す。gemは club_site と同じものを使う。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$(mktemp); trap 'rm -f "$out"' EXIT
BUNDLE_GEMFILE="$here/../club_site/Gemfile" bundle exec ruby "$here/record.rb" > "$out"
cp "$out" "$here/records.json"
