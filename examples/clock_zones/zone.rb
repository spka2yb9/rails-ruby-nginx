# frozen_string_literal: true

require "active_support/all"
require "active_support/testing/time_helpers"
require "mysql2"
require "json"
include ActiveSupport::Testing::TimeHelpers

Time.zone = "Tokyo"

# 8月21日の15時にチェックインする予約。キャンセルが無料なのは、宿泊の3日前の日付まで。
checkin_on = Date.new(2027, 8, 21)
checkin_at = Time.zone.local(2027, 8, 21, 15)

now = %w[18T14:00 18T20:00 19T08:00 19T09:00].to_h do |moment|
  travel_to(Time.zone.parse("2027-08-#{moment}")) do
    [moment, {
      now: Time.now, current: Time.current, today: Date.today, today_in_app: Date.current,
      free: {
        "Date.current <= checkin_on - 3" => Date.current <= checkin_on - 3,
        "Date.today <= checkin_on - 3" => Date.today <= checkin_on - 3,
        "Time.current <= checkin_at - 72.hours" => Time.current <= checkin_at - 72.hours
      }
    }]
  end
end
shown = now.transform_values { |row| row.transform_values { |value| value.is_a?(Hash) ? value : value.strftime(value.is_a?(Date) ? "%Y-%m-%d" : "%Y-%m-%d %H:%M %z") } }

# travel_to で固定した時刻が、MySQLの NOW() にも伝わるか。
mysql = Mysql2::Client.new(host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")), username: "recorder", password: ENV.fetch("LAB_PASSWORD"))
frozen = travel_to(Time.zone.local(2037, 1, 1)) { [Time.current.year, mysql.query("SELECT YEAR(NOW()) AS year").first["year"]].then { |ruby, db| {ruby: ruby == 2037, mysql: db == 2037} } }

puts JSON.generate({versions: {ruby: RUBY_VERSION, activesupport: ActiveSupport.version}, moments: shown, frozen:})
