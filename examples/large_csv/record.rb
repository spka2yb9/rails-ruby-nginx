# frozen_string_literal: true

# 80万行のCSVを、ファイル全体を読み込む書き方と、1行ずつ読む書き方で読み、時間とメモリの最大値を比べる。
require "csv"
require "json"
require "tempfile"

ROWS = 800_000
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)
def peak = File.read("/proc/self/status")[/VmHWM:\s+(\d+)/, 1].to_i / 1024

READERS = {
  #region parse
  "parse" => ->(path, &row) { CSV.parse(File.read(path), headers: true).each(&row) },
  #endregion
  "new" => ->(path, &row) { CSV.new(File.read(path), headers: true).each(&row) },
  "foreach" => ->(path, &row) { CSV.foreach(path, headers: true, &row) }
}.freeze

# 書き方ごとに新しいプロセスで実行し、ほかの書き方で使ったメモリを含めない。
def measure(path, reader)
  read, write = IO.pipe
  pid = fork do
    read.close
    base, started, count = peak, clock, 0
    READERS.fetch(reader).call(path) { |row| count += 1 if row["code"] }
    write.puts JSON.generate(rows: count, seconds: (clock - started).round(1), base:, peak:)
    exit! 0
  end
  write.close
  JSON.parse(read.read, symbolize_names: true).tap { Process.wait(pid) }
end

Tempfile.create(%w[items .csv]) do |file|
  file.puts "code,name,price,stock"
  ROWS.times { |i| file.puts format("%08d,商品の名前%d,%d,%d", i + 1, i + 1, (i % 90 + 10) * 10, i % 50) }
  file.flush
  puts JSON.pretty_generate({ruby: RUBY_VERSION, csv: CSV::VERSION, rows: ROWS, megabytes: (file.size / 1024.0 / 1024).round,
                             readers: READERS.keys.to_h { [it, measure(file.path, it)] }})
end
