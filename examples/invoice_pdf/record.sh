#!/usr/bin/env bash
# 第58章「請求書のPDF」の記録。examples/ で bash record.sh invoice_pdf を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# 同じHTMLを、日本語のフォントがある設定とない設定でPDFにする。備考にHTMLを書かれた場合は、外部につながらないネットワークの中でも試す。
# Chrome、Noto Sans JPのフォント、mutool（PDFを画像にする）、jq を使う。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap '[[ -z "${OUT:-}" ]] || cp "$work"/*.{html,json,pdf,png} "$OUT/" 2>/dev/null || true; rm -rf -- "$work"' EXIT
export BUNDLE_GEMFILE="$here/Gemfile" WORK="$work" CHROME_PATH="${CHROME_PATH:-/opt/google/chrome/chrome}"
# fonts <名前> <フォントのディレクトリ…>　指定したフォントだけを使う設定を書く。
fonts() {
  { echo '<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>'
    printf '<dir>%s</dir>' "${@:2}"
    echo "<cachedir>$work/cache-$1</cachedir></fontconfig>"; } >"$work/$1.conf"
}
# pdf <フォントの設定> <HTMLの名前> <PDFの名前>
pdf() { FONTCONFIG_FILE="$work/$1.conf" bundle exec ruby "$here/render.rb" "$work/$2.html" "$work/$3.pdf" >"$work/$3.json"; }
fonts none /usr/share/fonts/truetype/dejavu
fonts noto /usr/share/fonts/truetype/dejavu "${NOTO_DIR:-$HOME/.local/share/fonts/noto-cjk}"

bash "$here/fonts.sh" >"$work/ubuntu.json" & ubuntu=$!
FONTCONFIG_FILE="$work/noto.conf" bundle exec ruby "$here/record.rb" >"$work/base.json"
pdf none invoice none
pdf noto invoice noto
pdf noto note_html note_html
pdf noto note_text note_text
FONTCONFIG_FILE="$work/noto.conf" unshare -Urn bash "$here/network.sh" "$work/network.html" >"$work/network.json"
for name in none noto note_html note_text; do mutool draw -q -r 110 -o "$work/$name.png" "$work/$name.pdf" 1 2>/dev/null; done
wait "$ubuntu"
jq -n '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr(".json")), value: .}] | from_entries | .base + del(.base) | del(.note_html.text, .note_text.text)' "$work"/*.json >"$work/all"
[[ -n "${OUT:-}" ]] || { cp "$work/all" "$here/records.json"; cp "$work"/{none,noto,note_html,note_text}.png "$here/"; }
