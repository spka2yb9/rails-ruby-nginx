# frozen_string_literal: true

# 募集ページを0.2秒ごとに開き、途中でCSVの出力を4回始める。1行に1件、始めた時刻（秒）、終わった時刻、パス、ステータスコードを出力する。
# 同時に、空きメモリとPumaのプロセスごとのRSSも0.1秒ごとに記録する。
require "net/http"
seconds = Integer(ARGV[0])
clock = -> { Process.clock_gettime(Process::CLOCK_REALTIME) }
start = clock.call
puts "start\t#{start}"
rows = Queue.new
get = lambda do |path|
  from = clock.call
  status = begin
    # レスポンスが途中で切れたら、EOFError にする
    Net::HTTP.start("127.0.0.1", 80, open_timeout: 30, read_timeout: 65, ignore_eof: false) { |http| http.get(path).code }
  rescue StandardError => e
    e.class.name
  end
  rows << format("request\t%.3f\t%.3f\t%s\t%s", from - start, clock.call - start, path, status)
end
megabytes = ->(text, name) { text[/^#{name}:\s+(\d+)/, 1].to_i / 1024 }
memory = Thread.new do
  while clock.call - start < seconds
    available = megabytes.(File.read("/proc/meminfo"), "MemAvailable")
    processes = Dir["/proc/[0-9]*"].filter_map do |dir|
      name = File.read("#{dir}/cmdline")
      "#{File.basename(dir)}:#{name[/worker (\d+)/, 1] || 'master'}:#{megabytes.(File.read("#{dir}/status"), 'VmRSS')}" if name.start_with?("puma")
    rescue SystemCallError
      nil
    end
    rows << format("memory\t%.3f\t%d\t%s", clock.call - start, available, processes.join(" "))
    sleep 0.1
  end
end
plan = [2.0, 2.7, 3.4, 4.1].map { |at| [at, "/sales.csv"] } + Array.new(seconds * 5) { |n| [n / 5.0, "/events/12"] }
threads = plan.sort_by(&:first).map do |at, path|
  wait = start + at - clock.call
  sleep(wait) if wait.positive?
  Thread.new { get.(path) }
end
[*threads, memory].each(&:join)
puts rows.pop until rows.empty?
