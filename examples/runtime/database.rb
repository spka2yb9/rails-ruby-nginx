require "active_record"
require "json"

# record.sh が実行記録用に作った一時DBだけを使う。
ActiveRecord::Base.establish_connection(
  adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")),
  username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"
)
