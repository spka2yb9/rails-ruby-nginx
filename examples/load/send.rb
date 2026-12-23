# frozen_string_literal: true

# 予約の申し込みを送り、レスポンスタイムを記録する。1回の測定なので、値は実行のたびに変わる。
require "json"
require "mysql2"
require "net/http"

PORTS = {app: "APP_PORT", plain: "PLAIN_PORT", limited: "LIMITED_PORT", strict: "STRICT_PORT"}.transform_values { |name| ENV.fetch(name).to_i }
MEMBERS = 700
GOAL = 2
$stdout.sync = true

def now = Process.clock_gettime(Process::CLOCK_MONOTONIC)

def post(port, path, cookie = nil)
  Net::HTTP.start("127.0.0.1", port, nil, read_timeout: 60) do |http|
    http.post(path, "name=%E8%A6%8B%E6%9C%AC", {"Cookie" => cookie}.compact)
  end
end

# 1人が1回ずつ申し込めるように、会員ごとのセッションを先に作成する。
COOKIES = (2..MEMBERS + 1).each_slice(100).flat_map do |ids|
  ids.map { |id| Thread.new { post(PORTS[:app], "/login/#{id}")["set-cookie"][/\A[^;]+/] } }.map(&:value)
end
DB = Mysql2::Client.new(host: "127.0.0.1", port: ENV["LAB_PORT"].to_i, username: "recorder",
                        password: ENV["LAB_PASSWORD"], database: "rails_lab_recording")

def book(port, sessions) = post(port, "/events/12/reservations", sessions.pop(true))

#region open
# 前のレスポンスを待たずに、一定の間隔で送る。
def open_loop(port, sessions, rate:, seconds:)
  start = now
  threads = (rate * seconds).times.map do |i|
    due = start + i.fdiv(rate)
    sleep [due - now, 0].max
    Thread.new { [due - start, book(port, sessions), now - due] }
  end
  threads.map(&:value)
end
#endregion

#region closed
# users人が、それぞれレスポンスを受け取ってから次のリクエストを送る。
def closed_loop(port, sessions, users:, seconds:)
  start = now
  threads = Array.new(users) do
    Thread.new do
      rows = []
      while (sent = now) - start < seconds
        rows << [sent - start, book(port, sessions), now - sent]
      end
      rows
    end
  end
  threads.flat_map(&:value)
end
#endregion

def percentile(sorted, percent) = sorted[(sorted.size * percent / 100.0).ceil - 1]

# seconds秒間に送ったリクエストを集計する。line は、送った時刻0.5秒ごとのレスポンスタイムの中央値。
def summary(rows, seconds)
  accepted, refused = rows.partition { |_, response, _| response.code == "303" }
  strange = refused.map { |_, response, _| response.code } - ["429"]
  raise "想定外のステータスコード　#{strange.tally}" if strange.any?

  took = accepted.map(&:last).sort
  finished = accepted.count { |at, _, spent| (1..seconds).cover?(at + spent) }
  {
    sent: rows.size, refused: refused.size, good: took.count { |t| t <= GOAL },
    p50: percentile(took, 50).round(2), p95: percentile(took, 95).round(2), max: took.last.round(2),
    throughput: finished.fdiv(seconds - 1).round,
    line: accepted.group_by { |at, _, _| (at * 2).floor }.sort.map { |slot, list| [slot / 2.0, percentile(list.map(&:last).sort, 50).round(2)] }
  }
end

# 前の測定で作成した予約を削除してから実行する。
def measure(seconds)
  DB.query("DELETE FROM booking_changes")
  DB.query("DELETE FROM reservations")
  sessions = COOKIES.each_with_object(Queue.new) { |cookie, queue| queue << cookie }
  summary(yield(sessions), seconds)
end

# Pumaのワーカーが使ったCPU時間の合計（秒）
def cpu_time
  `pgrep -P #{ENV.fetch("PUMA_PID")}`.split.sum { |pid| File.read("/proc/#{pid}/stat")[/\) (.*)/, 1].split[11, 2].sum(&:to_i) } / 100.0
end

part = ARGV[0] || "all"
measure(2) { |sessions| open_loop(PORTS[:app], sessions, rate: 20, seconds: 2) }
File.write("locks.log", "")
result = {}
if %w[all open].include?(part)
  result[:open] = [20, 30, 40, 50].to_h do |rate|
    before, start = cpu_time, now
    run = measure(8) { |sessions| open_loop(PORTS[:app], sessions, rate:, seconds: 8) }
    [rate, {**run, cpu: ((cpu_time - before) / (now - start)).round(2)}]
  end
  held = File.readlines("locks.log").map(&:to_f)
  result[:lock] = {count: held.size, milliseconds: (1000 * held.sum / held.size).round(1)}
end
if %w[all closed].include?(part)
  result[:closed] = [5, 10, 20, 40].to_h do |users|
    [users, measure(4) { |sessions| closed_loop(PORTS[:app], sessions, users:, seconds: 4) }]
  end
end
if %w[all limit].include?(part)
  result[:limit] = %i[plain limited].to_h do |name|
    [name, measure(8) { |sessions| open_loop(PORTS[name], sessions, rate: 60, seconds: 8) }]
  end
  # 10件を同時に送り、Railsまで届いた件数を数える。
  result[:together] = %i[strict limited].to_h do |name|
    sleep 1.5
    codes = COOKIES.sample(10).map { |cookie| Thread.new { post(PORTS[name], "/events/12/reservations", cookie) } }.map(&:value)
    [name, {passed: codes.count { |r| r.code != "429" }, refused: codes.count { |r| r.code == "429" }}]
  end
  refusal = Array.new(60) { |i| Thread.new { post(PORTS[:limited], "/events/12/reservations", COOKIES[i]) } }.map(&:value).find { |r| r.code == "429" }
  result[:refusal] = {status: refusal.code.to_i, retry_after: refusal["retry-after"], title: refusal.body.force_encoding("UTF-8")[%r{<h1>(.*)</h1>}, 1]}
end
# 時刻と値の組は1行にまとめる。
puts JSON.pretty_generate(result).gsub(/\[\s+([\d.]+),\s+([\d.]+)\s+\]/, '[\1, \2]')
