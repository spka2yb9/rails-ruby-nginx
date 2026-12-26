# frozen_string_literal: true

# 仮想マシンの中で取った記録を、場面ごとに1つのJSONにまとめる。時刻は、記録を始めてからの秒数に直す。
require "json"
dir = ARGV[0]
read = ->(name) { File.readlines(File.join(dir, name), chomp: true) }
kernel, systemd, nginx, cpu, swap, policy = read.("server")

scenes = %w[stop continue lines limit two].map do |name|
  rows = read.("#{name}.load").map { |l| l.split("\t") }
  start = rows.shift.last.to_f
  since = ->(time) { (time.to_f - start).round(1) }
  # ジャーナルの1行は「時刻 ホスト名 プロセス名[PID]: 本文」
  journal = ->(file) { read.("#{name}.#{file}").grep(/^\d/).map { |l| l.match(/^(\S+) \S+ ([\w-]+)(?:\[\d+\])?: (.*)$/) }.map { |m| {at: since.(m[1]), from: m[2], text: m[3]} } }
  memory = rows.select { |r| r[0] == "memory" }.sort_by { |r| r[1].to_f }.map { |r| [r[1].to_f, r[2].to_i, r[3].to_s.split.map { |p| p.split(":") }] }
  requests = rows.select { |r| r[0] == "request" }.map { |_, from, to, path, status| {from: from.to_f.round(1), to: to.to_f.round(1), path:, status:} }.sort_by { |r| r[:from] }
  pages, exports = requests.partition { |r| r[:path] == "/events/12" }
  marks = read.("#{name}.csv").map(&:split)
  processes = memory.flat_map { |at, _, list| list.map { |pid, role, rss| {at:, pid:, role:, rss: rss.to_i} } }.group_by { |r| r[:pid] }.map do |pid, seen|
    starts = marks.select { |m| m[1] == pid && m[2] == "start" }.map { |m| since.(m[0]) }
    finishes = marks.select { |m| m[1] == pid && m[2] == "finish" }.map { |m| since.(m[0]) }
    {pid: Integer(pid), role: seen.first[:role], from: seen.first[:at].round(1), to: seen.last[:at].round(1), highest: seen.map { |r| r[:rss] }.max, starts:, finishes:}
  end
  kills = journal.("kernel").map do |line|
    pid = Integer(line[:text][/Killed process (\d+)/, 1])
    {at: line[:at], pid:, role: processes.find { |p| p[:pid] == pid }&.fetch(:role), rss: line[:text][/anon-rss:(\d+)kB/, 1].to_i / 1024, text: line[:text]}
  end
  show = read.("#{name}.show").to_h { |l| l.split("=", 2) }
  free = read.("#{name}.free")[1].split
  opened = read.("#{name}.rails").grep(/Started GET "\/sales\.csv"/).map { |l| l[/^\[([^\]]+)\]/, 1] }
  closed = read.("#{name}.rails").grep(/Completed \d+/).map { |l| l[/^\[([^\]]+)\]/, 1] }
  {
    name:, policy: show["OOMPolicy"], limit: show["MemoryMax"] == "infinity" ? nil : show["MemoryMax"].to_i / 1024 / 1024, restarts: show["NRestarts"].to_i,
    total: free[1].to_i, before: free[6].to_i, lowest: memory.map { |m| m[1] }.min,
    available: memory.each_slice(10).map { |s| [s.first[0].round, s.map { |m| m[1] }.min] },
    # 1秒以内に200が返った回数、1秒より後に200が返った回数、失敗した回数
    pages: {fast: 0, late: 0, failed: 0, **pages.map { |r| r[:status] != "200" ? :failed : r[:to] - r[:from] > 1 ? :late : :fast }.tally, total: pages.size, slowest: pages.map { |r| r[:to] - r[:from] }.max.round(1)},
    exports: exports.map { |r| r.slice(:from, :to, :status) },
    unfinished: (opened - closed).size,
    processes:, kills:, journal: journal.("puma"),
    reads: read.("#{name}.vmstat").drop(2).map { |l| l.split[8].to_i }
  }
end
puts JSON.pretty_generate({server: {kernel:, systemd:, nginx:, cpu: Integer(cpu), swap: Integer(swap), policy:}, rows: 300_000, scenes:})
