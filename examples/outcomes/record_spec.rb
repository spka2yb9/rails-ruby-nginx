# frozen_string_literal: true

require_relative "../member_setup"
require_relative "transfer"

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: Event.lease_connection.select_value("SELECT VERSION()")}
# 発行したSQLの種類
SHOW = {/\A(BEGIN|COMMIT|ROLLBACK)/ => ->(m) { m[1] }, /\AUPDATE/ => ->(*) { "UPDATE reservations SET status = 'cancelled' WHERE id = 2" },
        /COUNT/ => ->(*) { "SELECT COUNT(*) FROM reservations …" }, /\AINSERT INTO (\w+)/ => ->(m) { "INSERT INTO #{m[1]} …" }}.freeze

RSpec.describe "失敗の伝え方" do
  before do
    ActiveRecord::Base.connection.truncate_tables("booking_changes", "reservations", "events", "logins", "accounts")
    Account.insert_all!((1..5).map { |n| {id: n, email: "member#{n}@example.com", password_digest: "x"} })
    Event.insert_all!([[7, 5], [8, 3]].map { |id, capacity| {id:, organizer_id: 5, closes_at: Time.utc(2027, 8, 20, 9), capacity:} })
    Reservation.insert_all!([[1, 7, 1, "伊藤"], [2, 7, 2, "青木 葵"], [3, 8, 1, "伊藤"], [4, 8, 3, "森"], [5, 8, 4, "小林"]].map { |id, event_id, account_id, name| {id:, event_id:, account_id:, name:} })
  end

  it "保存と検索のメソッドは、失敗したときに返すものが違う" do
    outcome = lambda do |code|
      ticket = Reservation.find(2)
      ticket.name = ""
      value = binding.eval(code)
      value.is_a?(Reservation) ? "保存されていないオブジェクト（persisted? は #{value.persisted?}）" : value.inspect
    rescue ActiveRecord::ActiveRecordError => e
      "#{e.class} が発生する"
    end
    data[:methods] = [
      "Reservation.find_by(id: 99)", "Reservation.find(99)", "ticket.save", "ticket.save!",
      'ticket.update(name: "")', 'ticket.update!(name: "")', 'Reservation.create(name: "")', 'Reservation.create!(name: "")'
    ].map { |code| [code, outcome.call(code)] }
  end

  it "満席のときの伝え方で、残る行と画面の表示が変わる" do
    data[:transfers] = %i[with_false with_rollback with_error check_first].to_h do |way|
      Reservation.where(id: 2).update_all(status: "confirmed")
      ticket, event = Reservation.find(2), Event.find(8)
      sql = []
      value = nil
      message = ActiveSupport::Notifications.subscribed(->(*, p) { sql << p[:sql].delete("`") unless p[:name] == "SCHEMA" }, "sql.active_record") do
        Screen.message(ticket, event) do |*args|
          (value = Transfer.public_send(way, *args)).tap { value = value.inspect }
        rescue Reservation::Conflict => e
          value = "#{e.class} が発生"
          raise
        end
      end
      [way, {sql: sql.map { |s| SHOW.find { |re, _| s.match?(re) }.then { |re, show| show[s.match(re)] } },
             value:, message:, table: Reservation.find(2).status, object: ticket.status}]
    end
    expect(data[:transfers].values.map { _1[:table] }).to eq %w[cancelled confirmed confirmed confirmed]
  end

  it "空席があれば、どの書き方でも振り替えられる" do
    %i[with_false with_rollback with_error check_first].each do |way|
      Reservation.where(event_id: 8, account_id: [2, 4]).delete_all
      Reservation.where(id: 2).update_all(status: "confirmed")
      expect(Screen.message(Reservation.find(2), Event.find(8), &Transfer.method(way))).to eq "写真教室に振り替えました"
      expect(Event.find(8).reservations.confirmed.pluck(:name)).to eq ["伊藤", "森", "青木 葵"]
    end
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
