# frozen_string_literal: true

# 2人が同時に別の品名を問い合わせる操作を20回繰り返し、返ってきた品名を出力する。
require "json"
require "net/http"
asks = Array.new(20) do
  %w[双眼鏡 望遠鏡].map do |item|
    Thread.new do
      http = Net::HTTP.new("127.0.0.1", 9292)
      http.read_timeout = 2
      [item, http.get("/stock?item=#{URI.encode_www_form_component(item)}").body.dup.force_encoding("UTF-8")]
    rescue Net::ReadTimeout
      [item, "応答なし"]
    end
  end.map(&:value)
end
puts asks.flatten(1).to_json
