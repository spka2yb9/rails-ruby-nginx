# frozen_string_literal: true

lines = ->(file) { File.readlines(file, chomp: true) }
loads = [1, 0].product([1, 0]).map do |preload, eager|
  key = "#{preload}.#{eager}"
  role = lines.("workers.#{key}").to_h { |l| l.split("\t") }.transform_values { |i| "worker#{i}" }
  role[lines.("parent.#{key}")[0]] = "parent"
  read = ->(kind) { lines.("loads.#{key}.#{kind}").map { |l| pid, name = l.split("\t"); [role[pid], name] }.reject { |_, name| %w[served postcode.rb].include?(name) }.uniq }
  boot = read.("boot")
  { preload: preload == 1, eager: eager == 1, boot: boot.sort, request: (read.("served") - boot).sort }
end
memory = [1, 0].map do |preload|
  steps = lines.("memory.#{preload}").map { |l| l.split("\t") }.group_by(&:first)
  { preload: preload == 1, steps: steps.map { |step, rows|
    values = rows.map { |r| (r[2].to_i / 1024.0).round }.each_slice(2)
    { step:, processes: values.map { |rss, pss| { rss:, pss: } } }
  } }
end
starts = %w[parent worker].map do |place|
  asks = JSON.parse(File.read("ask.#{place}"))
  states = File.read("vacancy.#{place}").scan(/\{.*?\}/).map { |s| JSON.parse(s) }.uniq { |s| s["pid"] }
  { place:, asked: asks.size, wrong: asks.count { |item, got| item != got && got != "応答なし" }, lost: asks.count { |_, got| got == "応答なし" },
    alive: states.map { |s| s["alive"] }.uniq, moved: states.map { |s| s["moved"] }.uniq,
    warning: lines.("warning.#{place}").map { |l| l.sub(/\A\[\d+\] /, "").gsub(/0x\h+/, "0x0001").gsub(%r{/\S*/preload/}, "") } }
end
viewer = lines.("viewer.tsv").map { |l| scene, store, first, second = l.split("\t", -1); { scene:, store:, first:, second: } }
puts JSON.pretty_generate({ ruby: RUBY_VERSION, rails: "8.1.2", puma: "7.2.0", loads:, memory:, starts:, viewer: })
