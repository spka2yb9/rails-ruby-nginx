#!/usr/bin/env bash
# 第74章の記録。examples/ で bash record.sh feature_flag を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# PARTS に名前を渡すと、その部分だけを試して結果を表示する。アプリのコピーは一時ディレクトリに置き、最後に削除する。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export BUNDLE_GEMFILE="$here/Gemfile"

# version <名前> [上に重ねるディレクトリ…]　アプリのコピーを作る。本文に載せる範囲を示すコメントは取り除く。
version() {
  local name=$1 from; shift
  mkdir -p "$work/$name"; cp -r "$here/app/." "$work/$name/"; cp "$here/boot.rb" "$work/$name/"
  for from in "$@"; do cp -r "$here/$from/." "$work/$name/"; done
  find "$work/$name" -name '*.rb' -exec sed -i '/^ *#\(end\)\?region/d' {} +
}
# with_db <名前> <コマンド…>　部分ごとに別のデータベースを作って実行し、出力を <名前>.json に残す。
with_db() {
  local name=$1; shift
  export DATABASE="flag_$name"
  export DATABASE_URL="mysql2://root:$LAB_PASSWORD@127.0.0.1:$LAB_PORT/$DATABASE"
  MYSQL_PWD="$LAB_PASSWORD" ruby -rmysql2 -e 'Mysql2::Client.new(host: "127.0.0.1", port: ENV["LAB_PORT"].to_i, username: "root", password: ENV["LAB_PASSWORD"]).query("CREATE DATABASE #{ENV["DATABASE"]} CHARACTER SET utf8mb4")'
  APP_ROOT="$work/new" bundle exec ruby "$here/schema.rb"
  "$@" >"$work/$name.json"
}
servers() { with_db "$1" bundle exec ruby "$here/servers.rb" "$@"; }
# ruby_in <アプリの名前> <スクリプト>
ruby_in() { APP_ROOT="$work/$1" bundle exec ruby "$here/$2.rb"; }
# rspec_in <アプリの名前> <テストのファイル>　かかった時間とマシンのパスを除いた出力
rspec_in() {
  (cd "$work/$1" && APP_ROOT="$work/$1" bundle exec rspec "spec/$2_spec.rb" --no-color --format documentation 2>&1 || true) |
    sed -E '/^Finished in/d; /^\/|^ +# \//d' | jq -Rs .
}

# 並行して実行した部分がすべて成功するまで待つ。
finish() { local pid; for pid in $(jobs -p); do wait "$pid"; done; }
release() {
  (servers env "$work/old" "$work/env") &
  (servers none "$work/old" "$work/plain"; servers table "$work/old" "$work/new") &
  (servers row_first "$work/old" "$work/new" "$work/plain"; servers code_first "$work/old" "$work/new" "$work/plain") &
  finish
}
audience() {
  (export RANDOM_OPENS=1; with_db rand ruby_in rand audience) &
  (with_db member ruby_in new audience) &
  (export FLIPPER=1; with_db flipper ruby_in new audience) &
  finish
}
stop() {
  (with_db stop_before ruby_in stop stop) &
  (with_db stop_after ruby_in new stop) &
  finish
}
specs() {
  (with_db spec_leak rspec_in leak car_visit) &
  (with_db spec_good rspec_in new car_visit) &
  (with_db spec_limit rspec_in late features) &
  (with_db spec_cleaned rspec_in plain car_visit) &
  finish
}
# フラグを削除する差分。一時ディレクトリの名前は除く。
diffs() {
  (cd "$work" && git diff --no-index new plain || true) | sed -E 's#(a/)new/|(b/)plain/#\1\2#g; /^index /d' | jq -Rs . >"$work/cleanup.json"
}

version new; version old before/old; version plain cleanup; version env before/env
version rand before/rand; version stop before/stop; version leak before/leak; version late
# 期限を過ぎた日付で、期限のテストを実行する。
sed -i '1a require "active_support/testing/time_helpers"\nExtended = Object.new.extend(ActiveSupport::Testing::TimeHelpers)\nExtended.travel_to(Time.utc(2027, 9, 1, 3))' "$work/late/spec/features_spec.rb"
for part in ${PARTS:-release audience stop specs diffs}; do "$part"; done
bundle exec ruby -e 'require "rails"; require "puma/const"; require "flipper/version"; require "rspec/core/version"; require "json"
puts JSON.generate(ruby: RUBY_VERSION, rails: Rails.version, puma: Puma::Const::VERSION, flipper: Flipper::VERSION, rspec: RSpec::Core::Version::STRING)' >"$work/versions.json"
# 部分ごとの結果を、ファイル名をキーにして1つにまとめる。
jq -n '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr(".json")), value: .}] | sort_by(.key) | from_entries' "$work"/*.json >"$work/all"
if [[ -z "${PARTS:-}" ]]; then cp "$work/all" "$here/records.json"; else cat "$work/all"; fi
