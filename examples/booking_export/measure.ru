# measure.rb が起動するPumaの設定。WAY で書き方を、LAB_FAIL_AT で例外を発生させる予約番号を指定する。
require_relative "app/config/environment"
load File.join(__dir__, "ways/#{ENV.fetch("WAY")}.rb")

SQL_COUNT = [0]
ActiveSupport::Notifications.subscribe("sql.active_record") do |*, payload|
  SQL_COUNT[0] += 1 unless payload[:name] == "SCHEMA" || payload[:cached]
end
if (at = ENV["LAB_FAIL_AT"]&.to_i)
  BookingCsv.singleton_class.prepend(Module.new do
    define_method(:line) { |reservation| reservation.id > at ? raise(ActiveRecord::ConnectionFailed, "データベースとの接続が切れました") : super(reservation) }
  end)
end

run(lambda do |env|
  next Rails.application.call(env) unless env["PATH_INFO"] == "/lab"
  count, SQL_COUNT[0] = SQL_COUNT[0], 0
  [200, {}, [count.to_s]]
end)
