# frozen_string_literal: true

# 第60章。書き方と件数を変えて、最初の1行と最後の行が届くまでの時間、メモリの最大値を測る。
# 時間は繰り返した中で最も短い値、メモリは1回目の値を使う。
require_relative "boot"
require_relative "server"

# 主催者としてログインし、CSVをダウンロードする。先に1,000件で1回実行し、コードの読み込みの影響を除く。
def download(way, host, times: 5)
  server = Server.new(way)
  server.login(12)
  server.curl("/host/booking_csv")
  server.login(host)
  server.curl("/lab")
  before = server.memory("VmRSS")
  server.forget_peak
  run = -> { server.curl("/host/booking_csv") }
  first = run.call
  check("CSVの行数", first.slice(:status, :exit, :lines), {status: 200, exit: 0, lines: SIZES.fetch(host) + 1})
  peak = server.memory("VmHWM")
  server.curl("/lab")
  sql = server.body.to_i
  best = [first, *Array.new(times - 1) { run.call }].min_by { |result| result[:last] }
  {way:, count: SIZES.fetch(host), **best.slice(:first, :last, :bytes), before:, peak:, sql:}
ensure
  server&.stop
end

# 5人が同時にダウンロードし、Pumaの5つのスレッドを使っている間に、すぐにレスポンスを返すURLを開く。
def crowd(way, people)
  server = Server.new(way)
  server.login(HOST)
  server.curl("/host/booking_csv")
  runs = Array.new(2) do
    downloads = Array.new(people) { Thread.new { server.curl("/host/booking_csv", out: File::NULL)[:last] } }
    sleep 0.5
    other = server.curl("/lab")[:last]
    {way:, people:, last: downloads.map(&:value).max, other:}
  end
  runs.min_by { |run| run[:last] }
ensure
  server&.stop
end

fill
rows = %w[all batches stream].product(SIZES.keys.reverse).map { |way, host| download(way, host) }
rows << download("chunks", HOST) << download("subquery", HOST, times: 1)
save("cost.json", {rows:, crowd: crowd("batches", 5)})
puts File.read(File.join(__dir__, "cost.json"))
