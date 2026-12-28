# frozen_string_literal: true

# summary.rb <terraform plan の出力> <終了コード> [terraform show -json の出力]　件数、変わるリソース、出力の一部を取り出す。
# IDは、出てきた順に 1、2、3 と番号を付けた値に置き換える。
require "json"

SYMBOLS = {%w[create] => "+", %w[update] => "~", %w[delete] => "-", %w[delete create] => "-/+", %w[create delete] => "+/-"}.freeze
SHOWN = %w[id ami instance_type cidr_ipv4 description storage_encrypted from_port to_port ip_protocol security_group_id desired_count task_definition].freeze

def clean(text)
  numbers = Hash.new { |all, id| all[id] = all.count { |known, _| known[/\A\D+-/] == id[/\A\D+-/] } + 1 }
  text.gsub(/\b(i|sg|sgr|vpc|subnet)-[0-9a-f]{17}\b/) { "#{$1}-#{numbers[$&].to_s.rjust(17, "0")}" }
    .gsub(/\bdb-[0-9A-Z]{26}\b/, "db-#{"0" * 25}1")
    .gsub(%r{(targetgroup/events-app/)[0-9a-f]{16}}) { "#{$1}#{"0" * 15}1" }
end

# 変わる値のうち、変更の前と後の両方が決まっているもの
def diff(change)
  before, after = change.values_at("before", "after")
  return {} unless before && after
  SHOWN.filter_map { |key| [key, [before[key], after[key]]] if [before, after].all? { !it[key].nil? } && before[key] != after[key] }.to_h
end

output, code, json = ARGV
# 見出し、作り直しの原因になった行、変わる値、最後の件数だけを残す
printed = File.read(output).lines(chomp: true).reject { it.match?(/^[╷╵]$/) }.map { it.sub(/^│ ?/, "") }
kept = printed.select do |line|
  line.match?(/forces replacement|^  # |^ *[-+~\/]+ resource |^(?: {6}[-+~] | {8})(?:#{SHOWN.join("|")}) +=|^Plan: |^No changes|^Error: /)
end
kept = clean(kept.join("\n")).split("\n")
changes = json ? JSON.parse(File.read(json)).fetch("resource_changes", []) : []
items = changes.reject { it["change"]["actions"] == %w[no-op] && !it["previous_address"] && !it["change"]["importing"] }.map do |r|
  {
    address: r["address"], symbol: SYMBOLS.fetch(r["change"]["actions"], ""),
    because: (r["change"]["replace_paths"] || []).map { it.join(".") }, diff: diff(r["change"]), moved_from: r["previous_address"]
  }.compact
end
last = kept.reverse.find { it.match?(/^(Plan: |No changes)/) }
error = clean(printed.drop_while { !it.start_with?("Error: ") }.join("\n").strip) if code == "1"
puts JSON.generate({code: code.to_i, plan: last, items: items, lines: kept, error: error}.compact)
