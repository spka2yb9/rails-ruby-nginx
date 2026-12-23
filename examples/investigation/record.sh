#!/usr/bin/env bash
# examples/record.sh が起動した実行記録用のDBだけに接続する。
set -euo pipefail
: "${LAB_PORT:?bash record.sh investigation を実行してください}" "${LAB_PASSWORD:?}"
unset DATABASE_URL RAILS_MASTER_KEY
export RAILS_ENV=test
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export LAB_RESULTS="$work/result.json"
bundle exec rspec investigation/record_spec.rb --no-color --format documentation
if LOOKUP=before bundle exec rspec investigation/lookup_spec.rb --no-color > "$work/before"; then
  echo '修正前のコードで、テストが失敗しませんでした。' >&2
  exit 1
else
  [[ $? == 1 ]]
fi
grep -F 'KeyError:' "$work/before"
grep -F '1 example, 1 failure' "$work/before"
LOOKUP=after bundle exec rspec investigation/lookup_spec.rb --no-color > "$work/after"
grep -F '1 example, 0 failures' "$work/after"
ruby -rjson - "$work" <<'RUBY'
dir = ARGV.fetch(0)
data = JSON.parse(File.read(ENV.fetch("LAB_RESULTS")))
data["tests"] = %w[before after].map { |version| File.read("#{dir}/#{version}")[/^1 example, \d failures?$/] }
File.write("investigation/records.json", JSON.pretty_generate(data)+"\n")
RUBY
