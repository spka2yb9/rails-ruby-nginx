# frozen_string_literal: true

# 対策と設定ごとの記録を1つのJSONにまとめる。
require "json"

work = ARGV.fetch(0)
read = ->(kind, names) { names.to_h { |name| [name, JSON.parse(File.read("#{work}/#{kind}-#{name}.json"))] } }
puts JSON.pretty_generate(
  versions: {rails: "8.1.2", devise: "5.0.4", pwned: "2.4.1"},
  attacks: read.call("attacks", %w[now length lock leaked login]),
  requests: read.call("requests", %w[now timeout landing landing_only name])
)
