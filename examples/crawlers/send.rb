# frozen_string_literal: true

# 3種類の相手のリクエストを同時に送り、ステータスコードと、かかった時間を数える。
#   ruby send.rb <ポート>
require "json"
require "net/http"

GOOGLE = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1"
SENDERS = {
  crawler: Array.new(40) { |n| [GOOGLE, "66.249.66.#{n % 12 + 1}"] },
  school: Array.new(40) { [PHONE, "198.51.100.20"] },
  people: Array.new(20) { |n| [PHONE, "203.0.113.#{n + 1}"] }
}.freeze

port = Integer(ARGV[0])
ready = Queue.new
started = nil
results = SENDERS.map do |name, requests|
  threads = requests.map do |agent, address|
    Thread.new do
      Net::HTTP.start("127.0.0.1", port, read_timeout: 20) do |http|
        ready.pop
        code = http.get("/events", "User-Agent" => agent, "X-Forwarded-For" => address, "Host" => "events.example.com").code
        [code, Process.clock_gettime(Process::CLOCK_MONOTONIC) - started]
      end
    end
  end
  [name, threads]
end
sleep 0.5
started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
100.times { ready << true }
puts JSON.generate(results.to_h do |name, threads|
  got = threads.map(&:value)
  slowest = got.filter_map { |code, seconds| seconds if code == "200" }.max
  [name, {codes: got.map(&:first).tally.sort.to_h, slowest: slowest&.round(1)}]
end)
