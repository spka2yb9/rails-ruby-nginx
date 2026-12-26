# frozen_string_literal: true

require_relative "../measure_app/app"
EventsApp.initialize!
require_relative "workload"
require "json"

ROOT = Mysql2::Client.new(host: "127.0.0.1", port: ENV["LAB_PORT"].to_i, username: "root", password: ENV["LAB_PASSWORD"], database: "rails_lab_recording")
DB = ActiveRecord::Base.connection
START = Time.zone.local(2026, 12, 15)
CHANGES = 1_000_000

ROOT.query("SET GLOBAL innodb_stats_persistent_sample_pages = 100000")
ROOT.query("SET GLOBAL innodb_stats_auto_recalc = OFF")
LabTables.create
[Account, Event, Reservation, BookingChange].each(&:reset_column_information)
ROOT.query("CREATE TABLE digits (d INT PRIMARY KEY)")
ROOT.query("INSERT INTO digits VALUES #{(0..9).map { "(#{_1})" }.join(",")}")
NUMBERS = "(SELECT a.d + 10*b.d + 100*c.d + 1000*d.d + 10000*e.d AS n FROM digits a, digits b, digits c, digits d, digits e) numbers"
FROM_START = ->(seconds) { "'#{START.utc.strftime("%F %T")}' + INTERVAL FLOOR(#{seconds}) SECOND" }
ROOT.query("INSERT INTO accounts (id, email) SELECT n + 1, CONCAT('member', n + 1, '@example.test') FROM #{NUMBERS} ORDER BY n")
Event.insert_all!((1..333).map { |id| {id:, organizer_id: 1, title: "イベント#{id}", capacity: 300, closes_at: START, created_at: START, updated_at: START} })
# 200日分の予約が10万件。1つのイベントに300件ずつ登録し、20件に1件はキャンセル済みにする。
ROOT.query(<<~SQL)
  INSERT INTO reservations (id, event_id, account_id, name, source, status, created_at)
  SELECT n + 1, n MOD 333 + 1, n + 1, CONCAT('参加者', LPAD(n + 1, 6, '0')), 'web', IF(n MOD 20 = 0, 'cancelled', 'confirmed'), #{FROM_START.("n * 172.8")}
  FROM #{NUMBERS} ORDER BY n
SQL
# 変更履歴は、予約1件につき10行
ROOT.query(<<~SQL)
  INSERT INTO booking_changes (reservation_id, actor_id, action, created_at)
  SELECT n + 1, n + 1, ELT(d.d MOD 3 + 1, 'renamed', 'note_changed', 'cancelled'), #{FROM_START.("(n + d.d * 10000) MOD 100000 * 172.8")}
  FROM #{NUMBERS} JOIN digits d ORDER BY n, d.d
SQL
%w[accounts events reservations booking_changes].each { ROOT.query("ANALYZE TABLE #{_1}") }

def kind(text)
  case text
  when /FOR UPDATE/ then :lock
  when /FROM `booking_changes`/ then :report
  when /COUNT \( \* \)/ then :seats
  when /FROM `reservations`/ then :roster
  when /FROM `events`/ then :event
  end
end

# 先に来た処理がロックを取得した後に、もう1つの接続から同じイベントを確定する。
def confirm(id)
  locked = Queue.new
  first = Thread.new do
    ActiveRecord::Base.connection_pool.with_connection do
      Event.transaction { Event.lock.find(id); locked << true; sleep HELD }
    end
  end
  locked.pop
  Event.transaction { Event.lock.find(id) }
  first.join
end

SQLS = QUERIES.transform_values { |query| EVENTS.map { |id| query.(id).to_sql } }
def ten_minutes
  # インデックスを読み込む時間が数に入らないように、先に1回ずつ実行する。
  SQLS.each_value { |sqls| sqls.uniq.each { DB.select_rows(_1) } }
  ROOT.query("TRUNCATE TABLE performance_schema.events_statements_summary_by_digest")
  ROOT.query("TRUNCATE TABLE mysql.slow_log")
  TIMES.each { |name, times| times.times { |i| DB.select_rows(SQLS[name][i % 50]) } }
  CONFIRMATIONS.times { |i| confirm(EVENTS[i]) }
  ROOT.query(<<~SQL, symbolize_keys: true).filter_map { |row| (name = kind(row.delete(:text))) && [name, row.transform_values { _1.is_a?(Integer) ? _1 : _1.to_f.round(3) }] }.to_h
    SELECT DIGEST_TEXT AS text, COUNT_STAR AS times, SUM_TIMER_WAIT / 1e9 AS total,
      SUM_LOCK_TIME / 1e9 AS locked, SUM_CPU_TIME / 1e9 AS cpu, SUM_ROWS_EXAMINED AS examined, SUM_ROWS_SENT AS sent
    FROM performance_schema.events_statements_summary_by_digest WHERE SCHEMA_NAME = 'rails_lab_recording'
  SQL
end
# 3回実行し、種類ごとに合計が中央の回を選ぶ。ほかの処理の影響で遅くなった回を除くため。
def measure
  rounds = Array.new(3) { ten_minutes }
  rounds.first.keys.to_h { |name| [name, rounds.map { _1[name] }.sort_by { _1[:total] }[1]] }
    .transform_values { |row| {times: row[:times], average: (row[:total] / row[:times]).round(3)}.merge(row.except(:times)) }
    .sort_by { |_, row| -row[:total] }.to_h
end
def slow_log
  ROOT.query("SELECT TIME_TO_SEC(query_time) + MICROSECOND(query_time) / 1e6 AS seconds, CONVERT(sql_text USING utf8mb4) AS text FROM mysql.slow_log")
    .map { |row| {kind: kind(row["text"].gsub("(*)", " ( * )")), seconds: row["seconds"].to_f.round(2)} }
end

RSpec.describe "SQLの種類ごとの集計", order: :defined do
  data = {
    ruby: RUBY_VERSION, rails: Rails.version, mysql: DB.select_value("SELECT VERSION()"),
    rows: {reservations: Reservation.count, booking_changes: BookingChange.count},
    sqls: SQLS.transform_values(&:first).merge(lock: Event.lock.where(id: EVENTS.first).limit(1).to_sql)
      .transform_values { |sql| sql.delete("`").gsub(/\b(?:events|reservations|booking_changes)\.(?=\w|\*)/, "") }
  }
  before(:all) do
    data[:cpu_consumer] = ROOT.query("SELECT ENABLED FROM performance_schema.setup_consumers WHERE NAME = 'events_statements_cpu'").first["ENABLED"]
    data[:defaults] = %w[slow_query_log long_query_time log_output].to_h { |name| [name, ROOT.query("SELECT @@GLOBAL.#{name} AS v").first["v"]] }
    ROOT.query("UPDATE performance_schema.setup_consumers SET ENABLED = 'YES' WHERE NAME = 'events_statements_cpu'")
    ROOT.query("SET GLOBAL log_output = 'TABLE'")
    ROOT.query("SET GLOBAL long_query_time = 0.1")
    ROOT.query("SET GLOBAL slow_query_log = ON")
    # 基準の秒数は接続したときに決まるので、接続し直す。
    ActiveRecord::Base.connection_pool.disconnect!
  end

  it "インデックスを追加する前" do
    data[:none] = measure
    data[:slow] = slow_log
    data[:view] = ROOT.query(File.read(File.join(__dir__, "summary.sql"))).to_a
    expect(data[:none].keys.first).to eq :seats
    expect(data[:none].max_by { |_, row| row[:average] }.first).to eq :report
    expect(data[:slow].map { _1[:kind] }.uniq).to eq [:report]
  end

  FIXES.each do |name, (table, columns)|
    it "#{name} のインデックスだけを追加した後" do
      DB.add_index table, columns, name: "by_fix"
      ROOT.query("ANALYZE TABLE #{table}")
      data[:"#{name}_fixed"] = measure
      DB.remove_index table, name: "by_fix"
      expect(data[:"#{name}_fixed"][name][:average]).to be < data[:none][name][:average] / 2
    end
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
