# frozen_string_literal: true

# 6秒の間、募集ページを1秒に8件、申し込みを1秒に2件送る。送り始めてから10秒で打ち切る。
require "json"
require "net/http"

plan = Array.new(48) { |i| [i * 0.125, "/events/7"] } + Array.new(12) { |i| [i * 0.5 + 0.3, "/reservations"] }
zero = Time.now.to_f + 0.2
rows = plan.sort.map.with_index(1) { |(at, path), id| {id:, path:, sent: zero + at} }
rows.each do |row|
  Thread.new do
    sleep [row[:sent] - Time.now.to_f, 0].max
    Net::HTTP.start("127.0.0.1", 9292, read_timeout: 30) { |http| http.get(row[:path], "X-Id" => row[:id].to_s) }
    row[:got] = Time.now.to_f
  rescue StandardError
    nil
  end
end
sleep zero + 10 - Time.now.to_f
puts JSON.generate({zero:, rows:})
$stdout.flush
exit!(0) # 残りのレスポンスは待たない
