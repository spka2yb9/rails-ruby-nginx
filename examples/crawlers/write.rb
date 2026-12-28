# frozen_string_literal: true

require "date"

# 教材用のロードバランサーのアクセスログ。1分間に4,800件で、ふだんの8倍になる。時刻はUTCで、日本時間の9時は0時になる。
GOOGLE = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
BROWSERS = [
  "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36"
].freeze
# 「次の週」のリンクで、何年先までも続く一覧のURL
weeks = ->(n) { "/events?from=#{Date.new(2027, 7, 12) + 7 * n}" }
rows = []
add = lambda do |count, address, agent, path|
  count.times do |n|
    at = Time.utc(2027, 7, 6) + n * 60.0 / count
    rows << [at, address.(n), agent.(n), path.(n)]
  end
end
add.(2700, ->(n) { "66.249.66.#{n % 12 + 1}" }, ->(_) { GOOGLE }, ->(n) { n % 9 == 0 ? "/events/#{n % 40 + 1}" : weeks.(n) })
add.(900, ->(_) { "203.0.113.80" }, ->(_) { GOOGLE }, ->(n) { weeks.(n) })
add.(600, ->(n) { "192.0.2.#{n % 4 + 10}" }, ->(_) { "ExampleBot/2.0 (+https://bot.example.net/about)" }, weeks)
add.(600, ->(n) { "198.51.100.#{n % 90 + 1}" }, ->(n) { BROWSERS[[0, 0, 0, 1, 1, 2][n % 6]] }, ->(n) { ["/events", "/events/12", "/events/7", "/reservations/#{5000 + n}"][n % 4] })
rows.sort_by.with_index { |(at, *), n| [at, n] }.each.with_index do |(at, address, agent, path), n|
  time = at.strftime("%Y-%m-%dT%H:%M:%S.%6NZ")
  seconds = path.include?("from=") ? "0.500" : "0.082"
  puts "https #{time} app/events/50dc6c495c0c9188 #{address}:#{40_000 + n % 20_000} 10.0.1.1#{n % 3 + 1}:80 0.001 #{seconds} 0.000 200 200 512 9120 " \
    "\"GET https://events.example.com:443#{path} HTTP/1.1\" \"#{agent}\" - - - \"-\" \"events.example.com\" \"-\" 0 #{time} \"forward\" \"-\" \"-\" \"-\" \"200\" \"-\" \"-\" TID_0"
end
