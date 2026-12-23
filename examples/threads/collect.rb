# frozen_string_literal: true

lines = ->(file) { File.readlines(file, chomp: true) }
rows = ->(file) { lines.(file).map { |l| JSON.parse(l, symbolize_names: true) } }
# 記録した時刻を、最初のリクエストを送った時刻からのミリ秒に変換する。
turn = lambda do |base|
  app = rows.("#{base}.app").to_h { |r| [r[:id].to_i, r] }
  client = rows.("#{base}.client").sort_by { |r| app[r[:id]][:start] }
  zero = client.map { |r| r[:sent] }.min
  ms = ->(t) { ((t - zero) * 1000).round }
  pids = client.map { |r| app[r[:id]][:pid] }.uniq
  client.each_with_index.map do |r, i|
    a = app[r[:id]]
    { id: i + 1, worker: pids.index(a[:pid]), thread: a[:thread], sent: ms.(r[:sent]), start: ms.(a[:start]), end: ms.(a[:end]), got: ms.(r[:got]) }
  end
end
# PIDを、出てきた順に短い番号に置き換える。
numbers = {}
short = ->(n) { numbers[n] ||= (2101 + numbers.size).to_s }
list = lambda do |file|
  lines.(file).map { |l| l.split(" ", 3) }.map do |pid, parent, args|
    [short.(pid), numbers[parent].to_s, args.strip.gsub(/(?<=: )\d+(?= \[)/, &short)]
  end
end
hits = ->(file) { lines.(file).map(&short) }
workers = {
  before: list.("ps.before"), during: hits.("hit.during"), after: list.("ps.after"), later: hits.("hit.later"),
  log: lines.("again.log").map { |l| l.sub(/\A\[\d+\] /, "").sub(/(?<=PID: )\d+/, &short).sub(/ in [\d.]+s/, " in 0.0s") }
}
shapes = ->(dir) { Dir["#{dir}/*.app"].map { |f| f.delete_suffix(".app") }.sort }
queues = shapes.("queue").map { |f| File.basename(f).split(".").then { |shape, n| { shape:, n: n.to_i, rows: turn.(f) } } }
kinds = shapes.("kind").group_by { |f| File.basename(f).split(".").first(2) }.map do |(shape, kind), tries|
  { shape:, kind:, rows: tries.map(&turn).min_by { |rows| rows.map { |r| r[:got] }.max } }
end
slow = %w[true false].map do |q|
  app = rows.("slow.#{q}.app").to_h { |r| [r[:id].to_i, r] }
  client = rows.("slow.#{q}.client").sort_by { |r| r[:id] }
  zero = client[0][:sent]
  ms = ->(t) { ((t - zero) * 1000).round }
  { queue: q == "true", rows: client.map { |r| { sent: ms.(r[:sent]), whole: ms.(r[:whole]), start: ms.(app[r[:id]][:start]), got: ms.(r[:got]) } } }
end
puts JSON.pretty_generate({ ruby: RUBY_VERSION, puma: "7.2.0", workers:, queues:, kinds:, slow: })
