#!/usr/bin/env bash
# 第96章の「Ruby本体の脆弱性」。Rubyのバージョンだけを変え、教材用に用意した11件の脆弱性情報と照合する。
# 11件は、2026年12月25日の ruby-advisory-db で Ruby 3.4.8 が対象になるものすべて。説明文だけを短くした。
# 使い方　bash ruby_version_audit/record.sh
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
for version in 3.4.8 3.4.12 3.4.13; do
  docker run --rm --label rails-lab=dev -e BUNDLER_AUDIT_DB=/lab/advisories -v "$here:/lab:ro" "ruby:$version-slim" \
    bash -c 'gem install --silent ruby_audit -v 3.1.0 >/dev/null 2>&1; ruby-audit check --no-update || true' > "$work/$version"
done
ruby -rjson -e 'puts JSON.pretty_generate(ARGV.map { |f| {version: File.basename(f), output: File.read(f).strip} })' "$work"/3.4.{8,12,13} > "$work/records.json"
cp "$work/records.json" "$here/records.json"
