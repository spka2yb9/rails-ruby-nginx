# frozen_string_literal: true

require_relative "../member_setup"
require_relative "../duplicates/booking"
require_relative "../duplicates/migrations"
require_relative "booking"
require_relative "../turns"
ActiveRecord::Migration.verbose = false
[AddConfirmedAccountIdToReservations, AddUniqueBookingToReservations].each { |m| m.new.migrate(:up) }
Reservation.reset_column_information

PASSWORD = SecureRandom.hex(20)
%w[ito aoki mori host].each.with_index(1) { |name, id| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }
Account.create!(id: 5, email: "ueda@example.test", password: PASSWORD)
def db = ActiveRecord::Base.lease_connection
def pool = ActiveRecord::Base.connection_pool
QUIET = /\ASELECT `(accounts|events)`\.\*(?!.*FOR UPDATE)/
KEY = "index_reservations_on_event_id_and_confirmed_account_id"

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: db.select_value("SELECT VERSION()"), index: [], ways: [], locks: {}, tries: []}

# ロックの一覧を調べるためのMySQLユーザー。アプリケーションが使うユーザーには、この権限を付与しない。
class Watcher < ActiveRecord::Base
  self.abstract_class = true
  establish_connection(ActiveRecord::Base.connection_db_config.configuration_hash.merge(username: "root"))
end
def locks = Watcher.lease_connection.select_rows(<<~SQL)
  SELECT index_name, lock_mode, lock_data FROM performance_schema.data_locks
  WHERE lock_type = 'RECORD' ORDER BY index_name <> '#{KEY}', index_name, lock_data
SQL

RSpec.describe "存在しない行をロックしてから追加する", order: :defined do
  before do
    [Login, BookingChange, Reservation, Event].each(&:delete_all)
    [7, 8, 9].each { |id| Event.create!(id:, capacity: 10, organizer_id: 4, closes_at: 1.year.from_now) }
    Reservation.create!(id: 1, event_id: 7, account_id: 1, name: "伊藤")
    Reservation.create!(id: 2, event_id: 7, account_id: 3, name: "森")
    Reservation.create!(id: 3, event_id: 9, account_id: 2, name: "青木 葵")
  end

  def book(way, id, name)
    event, account = Event.find(8), Account.find(id)
    case way
    when "missing" then event.reserve_unless_found!(account, name)
    when "event" then event.reserve_with_event_lock!(account, name)
    when "insert" then event.book!(account, name)
    end
  end

  # 削除した行はインデックスにしばらく残る。ロックの範囲が変わらないように、イベント8へ予約を追加する前に調べる。
  # 検索のしかたごとに、取得されたロックを調べる。
  {
    "found" => "event_id = 7 AND confirmed_account_id = 1",
    "missing" => "event_id = 8 AND confirmed_account_id = 2",
    "range" => "event_id = 7"
  }.each do |kind, where|
    it "ロックの一覧を調べる #{kind}" do
      a = pool.checkout
      a.execute("BEGIN")
      sql = "SELECT id FROM reservations FORCE INDEX (#{KEY}) WHERE #{where} FOR UPDATE"
      found = a.select_values(sql)
      data[:locks][kind] = {where:, found:, rows: locks}
    ensure
      a.execute("ROLLBACK")
      pool.checkin(a)
    end
  end

  # 会員2の予約がないことを調べた後、別のコネクションで追加する。
  it "同じ間に入る予約の追加だけが待つ" do
    a, b = pool.checkout, pool.checkout
    data[:index] = db.select_rows("SELECT event_id, confirmed_account_id FROM reservations ORDER BY 1, 2")
    b.execute("SET SESSION innodb_lock_wait_timeout = 1")
    a.execute("BEGIN")
    a.select_all("SELECT * FROM reservations WHERE event_id = 8 AND confirmed_account_id = 2 FOR UPDATE")
    [[7, 2], [7, 5], [8, 3], [9, 1], [9, 3]].each do |event_id, account_id|
      b.execute("BEGIN")
      waited = begin
        b.execute("INSERT INTO reservations (event_id, account_id, name) VALUES (#{event_id}, #{account_id}, '予約')")
        false
      rescue ActiveRecord::LockWaitTimeout
        true
      end
      b.execute("ROLLBACK")
      data[:tries] << {event_id:, account_id:, waited:}
    end
    expect(data[:tries].map { _1[:waited] }).to eq([false, true, true, true, false])
  ensure
    a.execute("ROLLBACK")
    b.execute("SET SESSION innodb_lock_wait_timeout = 50")
    [a, b].each { pool.checkin(_1) }
  end

  %w[missing event insert].each do |way|
    it "青木さんと森さんが、まだ予約のない写真教室に同時に申し込む #{way}" do
      jobs = {"A" => [2, "青木 葵"], "B" => [3, "森"]}.transform_values { |id, name| -> { book(way, id, name) } }
      seen = Turns.new(quiet: QUIET).run(jobs)
      rows = Reservation.where(event_id: 8).order(:id).pluck(:name)
      expect(seen[:results]).to eq(["ok", way == "missing" ? "ActiveRecord::Deadlocked" : "ok"])
      expect(rows.size).to eq(way == "missing" ? 1 : 2)
      data[:ways] << {way:, **seen, rows:}
    end
  end

  it "READ COMMITTEDでは、同じメソッドでも2人とも予約できる" do
    both = Queue.new
    results = {2 => "青木 葵", 3 => "森"}.map do |id, name|
      Thread.new do
        Event.transaction(isolation: :read_committed) do
          mine = Event.find(8).reservations.lock.find_by(confirmed_account_id: id)
          both << id
          sleep 0.01 until both.size == 2
          mine || Event.find(8).reservations.create!(account_id: id, name:)
        end
        "ok"
      rescue ActiveRecord::ActiveRecordError => e
        e.class.name
      ensure
        ActiveRecord::Base.connection_handler.clear_active_connections!
      end
    end.map(&:value)
    data[:committed] = {results:, rows: Reservation.where(event_id: 8).order(:account_id).pluck(:name)}
    expect(results).to eq(%w[ok ok])
  end

  # 本文の「日ごとの貸し出し件数」で説明した書き方を確かめる。結果は記録しない。
  it "追加と加算を1つのSQLで実行すると、同時に実行してもエラーにならない" do
    db.create_table(:daily_loans) { |t| t.integer :day, null: false, index: {unique: true}; t.integer :loans, null: false }
    daily = Class.new(ActiveRecord::Base) { self.table_name = "daily_loans" }
    results = 50.times.flat_map do |day|
      gate = Queue.new
      threads = Array.new(4) do
        Thread.new do
          gate.pop
          daily.transaction { daily.upsert({day:, loans: 1}, on_duplicate: Arel.sql("loans = daily_loans.loans + 1")) }
          "ok"
        rescue ActiveRecord::ActiveRecordError => e
          e.class.name
        ensure
          ActiveRecord::Base.connection_handler.clear_active_connections!
        end
      end
      4.times { gate << true }
      threads.map(&:value)
    end
    expect(results.tally).to eq("ok" => 200)
    expect(daily.pluck(:loans).uniq).to eq([4])
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
