# frozen_string_literal: true

require_relative "../booking_app/setup"
require_relative "../intake/trial"
ActiveRecord::Schema.define do
  create_table :waitlist_entries do |t|
    t.references :event, foreign_key: true, null: false
    t.references :account, foreign_key: true, null: false
    t.string :state, null: false, default: "waiting"
    t.datetime :offered_until
  end
end

RSpec.configure do |c|
  c.around { |example| ActiveRecord::Base.transaction { example.run; raise ActiveRecord::Rollback } }
end
BookingApp.accounts
Event.create!(id: 7, capacity: 1, organizer_id: 4, closes_at: 1.year.from_now)
Reservation.create!(id: 1, event_id: 7, account_id: 1, name: "伊藤", status: "cancelled")
ActiveRecord::Base.connection.insert("INSERT INTO waitlist_entries (event_id, account_id) VALUES (7, 2)")

places, status = Open3.capture2e("grep", "-rn", "holding_seat", "app/models", chdir: BookingApp::ROOT)
raise places unless status.success?
examples = Trial.run(base: BookingApp::ROOT, spec: File.join(__dir__, "spec/offered_seat_spec.rb"), lib: BookingApp::MODELS) do
  load File.join(__dir__, "app/models/waitlist_entry.rb")
end

# 案内中の席を森さんが予約した後で、青木さんが案内を承諾する。
Dir[File.join(BookingApp::ROOT, BookingApp::MODELS), File.join(__dir__, "app/models/*.rb")].each { |f| load f }
WaitlistEntry.first.offer!
steps = {3 => "森", 2 => "青木 葵"}.map do |id, name|
  ticket = BookingIntake.call(event: Event.find(7), account: Account.find(id), name:, source: "web")
  {name:, result: ticket.status}
rescue Reservation::Conflict => e
  {name:, result: "#{e.class}: #{e.message}"}
end

data = {**BookingApp::VERSIONS, places: places.lines(chomp: true).sort, examples:, steps:}
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts "テスト#{examples.size}件（失敗#{examples.count { |e| !e[:passed] }}件）と、申し込み#{steps.size}件を記録しました"
