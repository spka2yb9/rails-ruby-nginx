#!/usr/bin/env bash
# 第52章の「システムスペック」のアプリで申し込みフォームの見た目を変え、申し込みのテストと、画面を調べるテストの出力を残す。
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
source=$here/../system_spec
export BUNDLE_GEMFILE="$source/Gemfile" RAILS_ENV=test SE_AVOID_STATS=true
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
bundle exec ruby "$source/setup.rb"

# app <名前> [差分…]
app() {
  cp -r "$source/project" "$work/$1"
  mkdir -p "$work/$1/public"
  cp "$here/../page_script/page/app/javascript/entry.js" "$work/$1/public/"
  : > "$work/$1/public/application.css"
  sed -i 's#^ *<link rel="icon"#    <link rel="stylesheet" href="/application.css">\n&#' "$work/$1/app/views/layouts/application.html.erb"
  cp event_page_spec.rb "$work/$1/spec/system/"
  local change
  for change in "${@:2}"; do sed 's#app/assets/stylesheets/#public/#g' "$change.diff" | patch -s -d "$work/$1" -p1; done
}
app before
app design design
app fixed design fix
for name in before design fixed; do
  for spec in booking_text event_page; do
    (cd "$work/$name" && timeout 60 bundle exec rspec "spec/system/${spec}_spec.rb" > "$work/$name-$spec.txt" 2>&1) || true
  done
done
bundle exec ruby -rjson -e '
  output = ->(app, spec) {
    File.read("#{ARGV[0]}/#{app}-#{spec}.txt").gsub(/^Finished in .*\n/, "").gsub(%r{/\S+?/(tmp/capybara/)\S+\.png}, "\\1failures_….png")
      .gsub(/ +$/, "").strip
  }
  File.write("records.json", JSON.pretty_generate(
    %w[before design fixed].to_h { |app| [app, {booking: output.(app, "booking_text"), page: output.(app, "event_page")}] }) << "\n")
' "$work"
echo "記録を書き出しました"
