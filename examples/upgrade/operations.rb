# frozen_string_literal: true

# 環境変数で選んだ設定で同じ操作を実行し、結果をJSONで出力する。
require_relative "boot"
require_relative "app"

def sql
  log = []
  note = lambda do |*, payload|
    next if payload[:name] == "SCHEMA" || payload[:sql].match?(/\A(BEGIN|COMMIT)/)
    values = payload[:binds].map(&:value_for_database)
    log << payload[:sql].delete("`").gsub("?") { ActiveRecord::Base.connection.quote(values.shift) }
  end
  ActiveSupport::Notifications.subscribed(note, "sql.active_record") { yield }
  log
end

result = {}
#region rename
result[:rename] = sql { Reservation.find(1).update!(name: "伊藤 春") }
#endregion

#region create
Reservation.create!(event_id: 7, account_id: 1, name: "森", entry_code: "A004")
result[:callbacks] = Reservation::SENT.dup
#endregion

#region code
result[:readonly] = begin
  ticket = Reservation.find(1)
  ticket.update!(entry_code: "A009")
  ticket.reload.entry_code
rescue StandardError => e
  "#{e.class}: #{e.message}"
end
#endregion

client = ActionDispatch::Integration::Session.new(Rails.application)
client.get("/events/8")
result[:json] = client.response.body
result[:regexp] = Regexp.timeout

# distinct を付けた場合と付けない場合に、update_all が発行するSQL。
now = Time.zone.local(2027, 8, 30)
ended = Event.joins(:reservations).where(starts_at: ..now)
ActiveSupport::Deprecation.new.silence { result[:archive] = [ended.distinct, ended].map { |events| sql { events.update_all(archived_at: now) }.first } }

Event.update_all(archived_at: nil)
Reservation.where(entry_code: "A004").delete_all
Reservation.where(id: 1).update_all(name: "伊藤")
puts JSON.generate(result)
