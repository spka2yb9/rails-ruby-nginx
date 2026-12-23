# frozen_string_literal: true

rows = ->(file) { File.readlines(file).map { |l| JSON.parse(l, symbolize_names: true) } }
app = ->(dir) { rows.("#{dir}/app.jsonl") }
logs = ->(dir) { File.readlines("#{dir}/rails.log", chomp: true).map { |l| l.sub(/\A\[\S+\] */, "") } }
ms = ->(zero) { ->(t) { ((t - zero) * 1000).round } }
# コネクションの取得を始めた時刻、取得した時刻、返却した時刻の組
loans = lambda do |marks, at|
  marks.select { |m| %w[ask lent back].include?(m[:kind]) }.slice_before { |m| m[:kind] == "ask" }.map do |set|
    set.to_h { |m| [m[:kind].to_sym, at.(m[:at])] }
  end
end
# 指定した時刻に最も近い記録
stat = ->(dir, time) { rows.("#{dir}/stat.jsonl").min_by { |r| (r[:at] - time).abs }[:stat] }

styles = %w[each within connection block].to_h do |style|
  marks = app.("style.#{style}")
  at = ms.(marks.find { |m| m[:kind] == "start" }[:at])
  sqls = marks.select { |m| m[:kind] == "sql" }.sort_by { |m| m[:from] }.map { |m| { from: at.(m[:from]), to: at.(m[:to]), sql: m[:sql] } }
  [style, { total: at.(marks.find { |m| m[:kind] == "end" }[:at]), loans: loans.(marks, at), sqls: }]
end
many = Dir["many.*"].sort.map do |dir|
  _, pool, limit, style = dir.split(".")
  client = rows.("#{dir}/client.jsonl").sort_by { |r| r[:id] }
  zero = client[0][:sent]
  at = ms.(zero)
  list = client.map do |r|
    { id: r[:id].to_i, sent: at.(r[:sent]), got: at.(r[:got]), status: r[:status], loans: loans.(app.(dir).select { |m| m[:id] == r[:id] }, at) }
  end
  { pool: pool.to_i, limit: limit.to_i, style:, rows: list, stat: stat.(dir, zero + 0.35), errors: logs.(dir).grep(/ConnectionTimeoutError/).uniq }
end
causes = %w[thread pool sql lock].to_h do |cause|
  dir = "cause.#{cause}"
  client = rows.("#{dir}/client.jsonl")
  target = client.find { |r| r[:id] == "target" }
  watch = client.find { |r| r[:watch] }
  at = ms.(target[:sent])
  marks = app.(dir).select { |m| m[:id] == "target" }
  completed = logs.(dir).grep(/Completed 201/).last
  [cause, {
    user: at.(target[:got]), start: at.(marks[0][:at]), end: at.(marks.last[:at]), loans: loans.(marks, at),
    completed: completed.sub(/ \| GC: .*/, ")"), took: completed[/in (\d+)ms/, 1].to_i, db: completed[/ActiveRecord: ([\d.]+)ms/, 1].to_f.round,
    stat: stat.(dir, watch[:watch]), list: watch[:list], locks: watch[:locks]
  }]
end
count = ->(file) { File.read(file).to_i }
refused = rows.("refused/client.jsonl").map { |r| r[:status] }.tally
puts JSON.pretty_generate({
  rails: "8.1.2", mysql: "8.4", puma: "7.2.0", styles:, many:, stats: { idle: stat.("stat.idle", Time.now.to_f), leak: stat.("stat.leak", Time.now.to_f) }, causes:,
  total: { before: count.("total.before"), after: count.("total.after") },
  refused: { made: refused[201], failed: refused[500], errors: logs.("refused").grep(/ActiveRecord::\w+ \(/).uniq }
})
