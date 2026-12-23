# frozen_string_literal: true

require_relative "../booking_app/setup"
require_relative "../intake/trial"
require "tempfile"
include ActiveSupport::Testing::TimeHelpers
ActiveRecord::Schema.define do
  add_column :events, :waitlist_enabled, :boolean, null: false, default: false
  create_table :waitlist_entries do |t|
    t.references :event, foreign_key: true, null: false
    t.references :account, foreign_key: true, null: false
    t.string :name, null: false
    t.string :state, null: false, default: "waiting"
    t.datetime :offered_until
  end
end
DB = ActiveRecord::Base.lease_connection
DB.schema_cache.clear!
[Event, Reservation].each(&:reset_column_information)

RSpec.configure do |c|
  c.include ActiveSupport::Testing::TimeHelpers
  c.around { |example| ActiveRecord::Base.transaction { example.run; raise ActiveRecord::Rollback } }
  c.after { travel_back }
end

# 定員1人の席を伊藤さんがキャンセルし、青木さんが待っている。
def at(month, day, hour, min = 0) = Time.zone.local(2027, month, day, hour, min)
BookingApp.accounts
Event.create!(id: 7, capacity: 1, organizer_id: 4, closes_at: at(8, 20, 18))
Reservation.create!(id: 1, event_id: 7, account_id: 1, name: "伊藤", status: "cancelled")
DB.insert("INSERT INTO waitlist_entries (event_id, account_id, name) VALUES (7, 2, '青木 葵')")

CHANGES = File.join(__dir__, "changes")
SEAT = File.join(__dir__, "../spike/spec/offered_seat_spec.rb")
ACCEPT = File.join(__dir__, "spec/offer_and_accept_spec.rb")
def patches(names) = names.map { |n| File.join(CHANGES, "#{n}.diff") }
def test(names, spec) = Trial.run(base: BookingApp::ROOT, spec:, patches: patches(names), lib: BookingApp::MODELS)

def capture
  list = []
  watch = lambda do |event|
    list << event.payload[:sql].squish unless event.payload[:name].in?(%w[SCHEMA TRANSACTION])
  end
  ActiveSupport::Notifications.subscribed(watch, "sql.active_record") { yield }
  list
end

# 設計案ごとに青木さんに案内する。青木さん自身が募集ページから申し込んだ結果と、
# 定員を2人に増やして森さんが申し込んだときのSQLを記録する。
def observe(name)
  Tempfile.create("observed") do |file|
    Trial.run(base: BookingApp::ROOT, spec: ACCEPT, patches: patches([name]), lib: BookingApp::MODELS) do
      travel_to at(8, 16, 18)
      ActiveRecord::Base.lease_connection.execute("ALTER TABLE reservations AUTO_INCREMENT = 2")
      ActiveRecord::Base.transaction do
        event = Event.find(7)
        WaitlistEntry.first.offer!
        own = begin
          BookingIntake.call(event:, account: Account.find(2), name: "青木 葵", source: "web").status
        rescue Reservation::Conflict => e
          "#{e.class}: #{e.message}"
        end
        event.update!(capacity: 2)
        view = Object.new.extend(ReservationsHelper)
        labels = event.reservations.where(account_id: 2).map { |r| view.status_label(r) }
        guest = Account.find(3)
        sql = capture { BookingIntake.call(event:, account: guest, name: "森", source: "web") }
        File.write(file.path, JSON.generate({labels:, own:, sql:}))
        raise ActiveRecord::Rollback
      end
      travel_back
    end
    JSON.parse(File.read(file.path), symbolize_names: true)
  end
end

designs = %w[held fixed seats].to_h do |name|
  files = Trial.numstat(File.join(CHANGES, "#{name}.diff"))
  [name, {files:, seat: test([name], SEAT), accept: test([name], ACCEPT), **observe(name)}]
end
steps = {first: %w[first], only_hold: %w[first only_hold], both: %w[first both], rename: %w[first both rename]}
        .transform_values { |names| {files: Trial.numstat(File.join(CHANGES, "#{names.last}.diff")), seat: test(["entry", *names], SEAT)} }
counted, held = ["holding_seat", '"held"'].map do |word|
  out, status = Open3.capture2e("grep", "-rn", word, "app", chdir: BookingApp::ROOT)
  raise out unless status.success?
  out.lines(chomp: true).sort
end

# 8月10日の問い合わせ。電話で申し込んだ2人に、予約確認メールが届いていない。
# 会員ID 412の予約は主催者が登録し、会員ID 430の予約はまだ登録していない。
Dir[File.join(BookingApp::ROOT, BookingApp::MODELS)].each { |f| load f }
class WaitlistEntry < ApplicationRecord; end
[412, 430].each { |id| Account.insert({id:, email: "guest#{id}@example.invalid", password_digest: "-"}) }
{reservations: 5401, outbound_messages: 5420}.each { |table, id| DB.execute("ALTER TABLE #{table} AUTO_INCREMENT = #{id}") }
Event.create!(id: 12, capacity: 300, organizer_id: 4, closes_at: at(8, 11, 18))
travel_to(at(8, 6, 17)) { BookingIntake.call(event: Event.find(12), account: Account.find(412), name: "参加者412", source: "host") }
OutboundMessage.sole.update!(state: "failed", attempts: 1)

def query(sql)
  got = DB.exec_query(sql)
  {sql:, columns: got.columns, rows: got.rows.map { |r| r.map { |v| v.is_a?(Time) ? v.utc.strftime("%F %T") : (v || "NULL").to_s } }}
rescue ActiveRecord::StatementInvalid => e
  {sql:, error: "ERROR #{e.cause.error_number} (#{e.cause.sql_state}): #{e.cause.message}"}
end
FAILED = "SELECT id, reservation_id, state FROM outbound_messages WHERE state = 'failed'"
def booking(id) = query("SELECT id, status, source FROM reservations WHERE event_id = 12 AND account_id = #{id}")
inquiries = {
  first: {booking: booking(412), message: query("SELECT id, kind, state, attempts FROM outbound_messages WHERE reservation_id = 5401"), failed: query(FAILED)}
}
# 会員ID 412の宛先を修正し、送信し直した後
OutboundMessage.sole.update!(state: "sent", attempts: 2)
inquiries[:second] = {booking: booking(430), failed: query(FAILED)}

# 引き継ぎ文のSQL。青木さんに案内した後、森さんは待っている。
DB.insert("INSERT INTO waitlist_entries (event_id, account_id, name) VALUES (7, 3, '森')")
WaitlistEntry.find_by!(account_id: 2).update!(state: "offered", offered_until: at(8, 18, 18))
handover = %w[status state].map { |c| query("SELECT account_id, #{c}, offered_until FROM waitlist_entries WHERE event_id = 7 ORDER BY id") }

data = {**BookingApp::VERSIONS, designs:, steps:, counted:, held:, inquiries:, handover:}
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts "3つの設計案、レビュー中の4つの差分、問い合わせと引き継ぎ文のSQLを記録しました"
