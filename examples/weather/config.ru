# frozen_string_literal: true

require "json"
require "net/http"
require_relative ENV.fetch("WEATHER_MODE")

# /events/7 は天気予報を表示する募集ページ、/reservations は天気予報を使わない申し込みの代わり。
run(lambda do |env|
  line = {id: env["HTTP_X_ID"].to_i, thread: Thread.current.name[/\d+$/].to_i, start: Time.now.to_f}
  save = -> { File.write("app.jsonl", "#{line.to_json}\n", mode: "a") }
  save.call # 打ち切ったときに処理中だったリクエストも残す
  env["PATH_INFO"] == "/events/7" ? WeatherForecast.fetch("2027-08-21") : sleep(0.05)
  line[:end] = Time.now.to_f
  save.call
  [200, {}, ["ok"]]
end)
