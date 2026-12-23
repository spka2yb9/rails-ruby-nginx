# frozen_string_literal: true

require_relative "../member_setup"
ActiveRecord::Schema.define do
  add_column :events, :booked_count, :integer, null: false, default: 0
end
Event.reset_column_information
require_relative "move"
require_relative "../turns"

PASSWORD = SecureRandom.hex(20)
%w[ito aoki mori host].each.with_index(1) { |name, id| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }
def db = ActiveRecord::Base.lease_connection
def pool = ActiveRecord::Base.connection_pool
QUIET = /\ASELECT `(accounts|reservations|events)`\.\*(?!.*(IN|FOR UPDATE))/

data = {ruby: RUBY_VERSION, rails: Rails.version, rspec: RSpec::Core::Version::STRING, mysql: db.select_value("SELECT VERSION()"),
        wait: db.select_value("SELECT @@innodb_lock_wait_timeout"), moves: [], counts: [], errors: [], shared: {}, retries: []}

# ロック待ちを調べるためのMySQLユーザー。アプリケーションが使うユーザーには、この権限を付与しない。
class Watcher < ActiveRecord::Base
  self.abstract_class = true
  establish_connection(ActiveRecord::Base.connection_db_config.configuration_hash.merge(username: "root"))
end

# 記録に失敗したとき、デフォルトの50秒を待たずに終わらせる。
Watcher.lease_connection.execute("SET GLOBAL innodb_lock_wait_timeout = 4")
db.execute("SET SESSION innodb_lock_wait_timeout = 4")

RSpec.describe "デッドロックとロック待ちの原因を調べる", order: :defined do
  #region clean
  before do
    [Login, BookingChange, Reservation, Event].each(&:delete_all)
    Event.create!(id: 7, capacity: 3, booked_count: 1, organizer_id: 4, closes_at: 1.year.from_now)
    Event.create!(id: 8, capacity: 3, booked_count: 1, organizer_id: 4, closes_at: 1.year.from_now)
    Reservation.create!(id: 1, event_id: 7, account_id: 1, name: "伊藤")
    Reservation.create!(id: 3, event_id: 8, account_id: 3, name: "森")
  end
  #endregion

  {"given" => :move_to!, "sorted" => :move_in_order!}.each do |way, method|
    it "2人が予約先のイベントを入れ替える #{way}" do
      jobs = {"A" => [1, 8], "B" => [3, 7]}.transform_values { |id, to| -> { Reservation.find(id).public_send(method, Event.find(to)) } }
      seen = Turns.new(quiet: QUIET).run(jobs)
      expect(seen[:results]).to eq(["ok", way == "given" ? "ActiveRecord::Deadlocked" : "ok"])
      data[:moves] << {way:, **seen, rows: Reservation.order(:id).pluck(:id, :event_id, :name)}
    end
  end

  # 2人が同じイベントに申し込む。booked_countは、予約を追加した後に更新される。
  {"after" => :count_after!, "first" => :lock_first!}.each do |way, method|
    it "予約を追加し、続けて件数を更新する #{way}" do
      Reservation.where(id: 3).delete_all
      jobs = {"A" => [2, "青木 葵"], "B" => [3, "森"]}.transform_values { |id, name| -> { Event.find(7).public_send(method, Account.find(id), name) } }
      seen = Turns.new(quiet: QUIET).run(jobs)
      rows = Reservation.where(event_id: 7).order(:id).pluck(:name)
      expect(rows.size).to eq(way == "after" ? 2 : 3)
      expect(Event.find(7).booked_count).to eq(rows.size)
      data[:counts] << {way:, **seen, rows:}
    end
  end

  def pair = Array.new(2) { pool.checkout }
  def give_back(conns) = conns.each { |c| c.execute("ROLLBACK"); pool.checkin(c) }
  def attempt(conn, sql)
    conn.execute(sql)
    nil
  rescue ActiveRecord::StatementInvalid => e
    [e.class.name, e.message]
  end

  # エラーの後に COMMIT を実行すると、前の変更が残るかどうかが違う。
  it "ロック待ちのタイムアウトは、待ったSQLだけをロールバックする" do
    a, b = conns = pair
    b.execute("SET SESSION innodb_lock_wait_timeout = 1")
    a.execute("BEGIN")
    a.execute("SELECT * FROM events WHERE id = 7 FOR UPDATE")
    b.execute("BEGIN")
    b.execute("UPDATE reservations SET name = '森 光' WHERE id = 3")
    error = attempt(b, "UPDATE events SET booked_count = 2 WHERE id = 7")
    expect(error.first).to eq("ActiveRecord::LockWaitTimeout")
    b.execute("COMMIT")
    data[:errors] << {kind: "timeout", error:, name: Reservation.find(3).name}
    expect(Reservation.find(3).name).to eq("森 光")
  ensure
    b.execute("SET SESSION innodb_lock_wait_timeout = 4")
    give_back(conns)
  end

  it "デッドロックは、トランザクション全体をロールバックする" do
    a, b = conns = pair
    a.execute("BEGIN")
    a.execute("UPDATE events SET booked_count = 1, capacity = 4 WHERE id = 7")
    a.execute("UPDATE reservations SET note = '双眼鏡' WHERE id = 1")
    b.execute("BEGIN")
    b.execute("UPDATE reservations SET name = '森 光' WHERE id = 3")
    waiting = Thread.new { attempt(a, "UPDATE reservations SET note = '三脚' WHERE id = 3") }
    sleep 0.3
    error = attempt(b, "UPDATE events SET booked_count = 2 WHERE id = 7")
    expect(waiting.value).to be_nil
    expect(error&.first).to eq("ActiveRecord::Deadlocked")
    b.execute("COMMIT")
    a.execute("ROLLBACK")
    data[:errors] << {kind: "deadlock", error:, name: Reservation.find(3).name}
    expect(Reservation.find(3).name).to eq("森")
  ensure
    give_back(conns)
  end

  it "ロックを保持したまま、SQLを実行していないコネクションを見つける" do
    a, b = conns = pair
    a.execute("BEGIN")
    a.execute("SELECT * FROM events WHERE id = 7 FOR UPDATE")
    waiting = Thread.new { b.execute("BEGIN"); attempt(b, "UPDATE events SET booked_count = 2 WHERE id = 7") }
    sleep 1.3
    ids = {a.select_value("SELECT CONNECTION_ID()") => 41, Watcher.lease_connection.select_value("SELECT trx_mysql_thread_id FROM information_schema.innodb_trx WHERE trx_state = 'LOCK WAIT'") => 58}
    row = Watcher.lease_connection.select_one("SELECT locked_table_name, locked_index, waiting_pid, waiting_query, blocking_pid, blocking_query FROM sys.innodb_lock_waits")
    list = Watcher.lease_connection.select_all("SELECT id, command, info FROM information_schema.processlist WHERE id IN (#{ids.keys.join(',')}) ORDER BY id").to_a
    expect(row["blocking_query"]).to be_nil
    data[:waits] = {row: row.merge("waiting_pid" => ids.fetch(row["waiting_pid"]), "blocking_pid" => ids.fetch(row["blocking_pid"])),
                    processes: list.map { |p| {id: ids.fetch(p["id"] || p["ID"]), command: p["command"] || p["COMMAND"], info: p["info"] || p["INFO"]} }}
    a.execute("ROLLBACK")
    expect(waiting.value).to be_nil
  ensure
    give_back(conns)
  end

  it "MySQLが最後に検出したデッドロックの記録を読む" do
    text = Watcher.lease_connection.select_one("SHOW ENGINE INNODB STATUS")["Status"]
    part = text[/LATEST DETECTED DEADLOCK.*?WE ROLL BACK TRANSACTION \(\d\)/m]
    data[:status] = part.lines.map(&:chomp).select { |l| l.match?(/\*\*\*|UPDATE|RECORD LOCKS/) }
                        .map { |l| l.gsub(/space id \d+ page no \d+ n bits \d+ /, "").gsub(/ trx id \d+/, "").gsub(/`rails_lab_recording`\./, "").delete("`") }
    expect(data[:status].join).to include("WE ROLL BACK TRANSACTION")
  end

  # 全員が1つのコネクションを使うと、ロックを待つことはない。
  it "コネクションを共有するテストでは、ロック待ちが発生しない" do
    %w[shared separate].each do |kind|
      pool.pin_connection!(true) if kind == "shared"
      started = Queue.new
      finish = Queue.new
      first = Thread.new do
        pool.with_connection do |c|
          c.transaction { c.execute("SELECT * FROM events WHERE id = 7 FOR UPDATE"); started << c.select_value("SELECT CONNECTION_ID()"); finish.pop if kind == "separate" }
        end
      end
      one = started.pop
      first.join if kind == "shared"
      two, done = nil, false
      second = Thread.new { pool.with_connection { |c| two = c.select_value("SELECT CONNECTION_ID()"); c.execute("UPDATE events SET booked_count = 9 WHERE id = 7"); done = true } }
      second.join(0.6)
      data[:shared][kind] = {same_connection: one == two, waited: !done}
      finish << true
      [first, second].each(&:join)
    ensure
      pool.unpin_connection! if kind == "shared"
    end
    expect(data[:shared]).to eq("shared" => {same_connection: true, waited: false}, "separate" => {same_connection: false, waited: true})
  end

  # 別のコネクションで先にイベント8を更新しておき、リトライする処理を指定した回数だけ失敗させる。
  def collide(times)
    other, waiting = pool.checkout, nil
    settle = -> { waiting&.join; other.execute("ROLLBACK") }
    hit = lambda do
      settle.call
      next if (times -= 1).negative?
      other.execute("BEGIN")
      other.execute("UPDATE reservations SET note = 'メモ#{times}' WHERE id IN (1, 3)")
      # MySQLは変更が少ないほうをロールバックする。リトライする処理が選ばれるように、相手の変更を増やす。
      other.execute("UPDATE accounts SET password_digest = REVERSE(password_digest) WHERE id <> 2")
      other.execute("UPDATE events SET capacity = capacity + 1 WHERE id = 8")
      waiting = Thread.new { attempt(other, "UPDATE events SET capacity = capacity + 1 WHERE id = 7") }
      sleep 0.2
    end
    [hit, settle, -> { settle.call; pool.checkin(other) }]
  end

  # 予約番号2をキャンセルし、同じ人の新しい予約を追加する。
  {"inside" => 1, "outside" => 1, "mail" => 1, "limit" => 3}.each do |place, times|
    it "リトライする範囲を変える #{place}" do
      Reservation.create!(id: 2, event_id: 7, account_id: 2, name: "青木 葵")
      log = []
      hit, settle, close = collide(times)
      mail = -> { log << "mail" }
      cancel = -> { Reservation.find(2).update!(status: "cancelled"); log << "cancel" }
      book = lambda do
        Event.find(7).reservations.create!(account_id: 2, name: "青木 葵")
        log << "book"
        hit.call
        Event.where(id: 8).update_all("booked_count = booked_count + 1")
        log << "count"
      rescue ActiveRecord::Deadlocked
        log << "deadlock"
        settle.call
        raise
      end
      result = begin
        case place
        when "inside" then Reservation.transaction { cancel.call; Retrying.call(&book) }; mail.call
        when "mail" then Retrying.call { mail.call; Reservation.transaction { cancel.call; book.call } }
        else Retrying.call { Reservation.transaction { cancel.call; book.call } }; mail.call
        end
        "ok"
      rescue ActiveRecord::Deadlocked => e
        e.class.name
      end
      close.call
      expect(log.count("deadlock")).to eq(times)
      data[:retries] << {place:, result:, log:, rows: Reservation.where(account_id: 2).order(:id).pluck(:status), booked_count: Event.find(8).booked_count}
    end
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
