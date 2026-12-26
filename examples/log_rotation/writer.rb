# frozen_string_literal: true

# Railsのロガーと同じくファイルを開いたまま、番号を付けた行を書き続ける。TERMを受け取ったら、書いた行数を記録して終わる。
require "logger"

log = Logger.new("/srv/events/shared/log/production.log", formatter: ->(_, _, _, message) { "#{message}\n" })
stop = false
trap("TERM") { stop = true }
written = 0
until stop
  log.info("Completed 200 OK in 12ms line=#{written += 1}")
  sleep 0.0005
end
File.write("/tmp/written", written)
