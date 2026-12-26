#!/usr/bin/env bash
# 第73章の記録。examples/ で bash record.sh pipeline を実行すると、使い捨てのMySQLを起動してから、このファイルが呼ばれる。
# PARTS に名前を渡すと、その部分だけを試して結果を表示する。アプリのコピーは一時ディレクトリに置き、最後に削除する。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export BUNDLE_GEMFILE="$here/Gemfile" RAILS_ENV=test
export DATABASE_URL="mysql2://recorder:$LAB_PASSWORD@127.0.0.1:$LAB_PORT/rails_lab_recording"

# prepare [上に重ねるディレクトリ]　アプリのコピーを作る。本文に載せる範囲を示すコメントは取り除く。
prepare() {
  rm -rf "$work/app"; cp -r "$here/site" "$work/app"; cp "$here"/Gemfile* "$work/app/"
  [[ -z "${1:-}" ]] || cp -r "$here/failing/$1/." "$work/app/"
  find "$work/app" -name '*.rb' -exec sed -i '/^ *#\(end\)\?region/d' {} +
}
# output <結果の名前> <コマンド…>　出力と終了ステータスを残す。日時、かかった時間、マシンのパスは除く。
output() {
  local name=$1 status=0; shift
  (cd "$work/app" && "$@") >"$work/$name.out" 2>&1 || status=$?
  sed -i -E '/^(Application Path|Scan Date|Duration|Checks Run|Finished in)/d' "$work/$name.out"
  jq -Rs --argjson status "$status" '{output: ., status: $status}' "$work/$name.out" >"$work/$name.json"
}
checks() {
  local state
  mkdir -p "$work/advisories/gems"
  for state in good style security deadline; do
    if [[ $state == good ]]; then prepare; else prepare "$state"; fi
    output "${state}_rubocop" bundle exec rubocop --no-color --cache false &
    output "${state}_brakeman" bundle exec brakeman --no-pager -q &
    output "${state}_audit" bundle exec bundle-audit check --database "$work/advisories" &
    output "${state}_rspec" bundle exec rspec --no-color &
    wait
  done
}
# PRに入っていた .rubocop.yml から、検査をするジョブの環境変数を読み取る。値は記録用のダミー。
peek() {
  prepare
  cp "$here/peek.rb" "$work/app/lib.rb"
  printf 'require: ./lib.rb\n' >>"$work/app/.rubocop.yml"
  AWS_SECRET_ACCESS_KEY=dummy output peek bundle exec rubocop --no-color --cache false
}
metrics() { ruby "$here/metrics.rb" >"$work/metrics.json"; }
deploys() { env -u BUNDLE_PATH BUNDLE_GEMFILE="$here/../rollout/Gemfile" ruby "$here/deploys.rb" >"$work/deploys.json"; }

prepare
(cd "$work/app" && bundle exec ruby -e 'require "./config/environment"; ActiveRecord::Schema.verbose = false; load "db/schema.rb"')
for part in ${PARTS:-checks peek deploys metrics}; do "$part"; done
bundle exec ruby -rrails -rbrakeman/version -rrubocop/version -rbundler/audit/version -rrspec/core/version \
  -e 'puts JSON.generate(ruby: RUBY_VERSION, rails: Rails.version, rubocop: RuboCop::Version::STRING, brakeman: Brakeman::Version, bundler_audit: Bundler::Audit::VERSION, rspec: RSpec::Core::Version::STRING)' >"$work/versions.json"
# 部分ごとの結果を、ファイル名をキーにして1つにまとめる。
jq -n '[inputs | {key: (input_filename | split("/")[-1] | rtrimstr(".json")), value: .}] | sort_by(.key) | from_entries' "$work"/*.json >"$work/all"
if [[ -z "${PARTS:-}" ]]; then cp "$work/all" "$here/records.json"; else cat "$work/all"; fi
