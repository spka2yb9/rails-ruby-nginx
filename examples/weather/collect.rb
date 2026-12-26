# frozen_string_literal: true

modes = %w[before limited breaker].map do |mode|
  client = JSON.parse(File.read("#{mode}.client"), symbolize_names: true)
  app = File.readlines("#{mode}.app").map { |l| JSON.parse(l, symbolize_names: true) }.to_h { |r| [r[:id], r] }
  ms = ->(time) { time && ((time - client[:zero]) * 1000).round }
  rows = client[:rows].map do |r|
    done = app[r[:id]]
    {event: r[:path] == "/events/7", sent: ms.(r[:sent]), start: ms.(done&.fetch(:start)), end: ms.(done&.dig(:end)), got: ms.(r[:got]), thread: done&.fetch(:thread)}
  end
  {mode:, rows:}
end
# リクエストを処理するスレッドだけを選び、行を抜き出す。ファイル名と行番号は、本文に載せたコードに合わせる。
threads = {single: 0, cluster: 2}.transform_values do |workers|
  JSON.parse(File.read("threads-#{workers}.json")).filter_map do |t|
    next unless t["name"].match?(/puma srv tp \d+/)
    t["backtrace"].grep(/'(IO#wait_readable|Net::HTTPResponse\.read_status_line|Net::HTTP#get|WeatherForecast\.fetch)'\z/).map do |line|
      line.sub(%r{\A.*/(?=net/)}, "").sub(/\A.*before\.rb:(\d+)/) { "app/models/weather_forecast.rb:#{$1.to_i - 3}" }
    end
  end
end
puts JSON.pretty_generate({ruby: RUBY_VERSION, puma: "7.2.0", threads: 5, limit: 10_000, retried: JSON.parse(File.read("retries.json")), threads_doing: threads, modes:})
