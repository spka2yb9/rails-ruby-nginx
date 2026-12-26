# frozen_string_literal: true

# 募集ページを0.1秒ごとに開き、開いた時刻とステータスコードを1行ずつ出力する。/srv/stop ができたら終わる。
require "net/http"
clock = -> { Process.clock_gettime(Process::CLOCK_REALTIME) }
rows = Queue.new
threads = []
until File.exist?("/srv/stop")
  threads << Thread.new(clock.call) do |from|
    status = begin
      Net::HTTP.start("127.0.0.1", 80, open_timeout: 10, read_timeout: 65) { |http| http.get("/events/12").code }
    rescue StandardError => e
      e.class.name
    end
    rows << format("%.3f %.3f %s", from, clock.call, status)
  end
  sleep 0.1
end
threads.each(&:join)
puts rows.pop until rows.empty?
