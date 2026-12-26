# frozen_string_literal: true

# 講演会の予約が1,400件から1,600件に増えると、MySQLが選ぶインデックスが変わり、一覧が遅くなることを記録する。
require_relative "../measure_app/app"
EventsApp.initialize!
require_relative "latest"
require "json"

ROOT = Mysql2::Client.new(host: "127.0.0.1", port: ENV["LAB_PORT"].to_i, username: "root", password: ENV["LAB_PASSWORD"], database: "rails_lab_recording")
DB = ActiveRecord::Base.connection
ALL = 100_000
LECTURE = 501
START = Time.zone.local(2026, 12, 15)
STARTED = START.utc.strftime("%F %T")

# 統計情報を作成するときに読むページを増やし、見積もりが毎回同じになるようにする。
ROOT.query("SET GLOBAL innodb_stats_persistent_sample_pages = 100000")
ROOT.query("SET GLOBAL innodb_stats_auto_recalc = OFF")
LabTables.create
ActiveRecord::Schema.define { add_index :reservations, :created_at }
Reservation.reset_column_information
ROOT.query("CREATE TABLE digits (d INT PRIMARY KEY)")
ROOT.query("INSERT INTO digits VALUES #{(0..9).map { "(#{_1})" }.join(",")}")
NUMBERS = "(SELECT a.d + 10*b.d + 100*c.d + 1000*d.d + 10000*e.d AS n FROM digits a, digits b, digits c, digits d, digits e) numbers"
Account.insert_all!((1..1000).map { |id| {id:, email: "member#{id}@example.test"} })
Event.insert_all!((1..LECTURE).map { |id| {id:, organizer_id: 1, title: "イベント#{id}", capacity: 5000, closes_at: START, created_at: START, updated_at: START} })
# ほかのイベントの予約は1日500件、12月15日から200日分
ROOT.query(<<~SQL)
  INSERT INTO reservations (id, event_id, account_id, name, source, status, created_at)
  SELECT n + 1, n DIV 200 + 1, n MOD 1000 + 1, CONCAT('参加者', LPAD(n + 1, 6, '0')), 'web', 'confirmed', '#{STARTED}' + INTERVAL FLOOR(n * 172.8) SECOND
  FROM #{NUMBERS} ORDER BY n
SQL
# 講演会の予約。12月20日から2日間に受け付けた日時のまま、2回に分けて移す
def move(from, count)
  ROOT.query(<<~SQL)
    INSERT INTO reservations (event_id, account_id, name, source, status, created_at)
    SELECT #{LECTURE}, n MOD 1000 + 1, CONCAT('受講者', LPAD(n + 1, 4, '0')), 'csv', 'confirmed', '2026-12-20 00:00:00' + INTERVAL n * 100 SECOND
    FROM #{NUMBERS} WHERE n >= #{from} AND n < #{from + count} ORDER BY n
  SQL
  ROOT.query("ANALYZE TABLE reservations")
end

def handlers = DB.select_rows("SHOW SESSION STATUS LIKE 'Handler_read%'").to_h.transform_values(&:to_i)
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)
def examine(search)
  sql = search.to_sql
  DB.select_rows(sql) # テーブルの定義を読み込む処理が数に入らないように、先に1回実行する
  before = handlers
  ids = DB.select_rows(sql).map(&:first)
  after = handlers
  times = Array.new(21) { t = clock; DB.select_rows(sql); clock - t }
  {sql: sql.delete("`").gsub("reservations.", ""), ids:,
   explain: DB.select_all("EXPLAIN #{sql}").to_a.first.slice("type", "key", "rows", "Extra"),
   reads: after.to_h { |k, v| [k.delete_prefix("Handler_read_"), v - before[k]] }.reject { |_, v| v.zero? },
   ms: (times.sort[10] * 1000).round(1)}
end

RSpec.describe "件数が増えて実行計画が変わる一覧", order: :defined do
  data = {mysql: DB.select_value("SELECT VERSION()"), others: ALL, runs: []}
  keep = lambda do |count, way, search|
    run = examine(search)
    data[:runs] << {count:, way:, same: run[:ids] == Reservation.where(event_id: LECTURE).order(created_at: :desc).to_a.first(20).map(&:id)}.merge(run.except(:ids))
  end
  latest = -> { Reservation.latest_of(LECTURE) }

  it "予約を移した後の実行計画と時間を調べる" do
    move(0, 1400)
    keep.(1400, "none", latest.())
    keep.(1400, "hint", latest.().without_date_index)
    move(1400, 200)
    keep.(1600, "none", latest.())
    keep.(1600, "hint", latest.().without_date_index)
    data[:estimate] = DB.select_rows("EXPLAIN ANALYZE #{latest.().to_sql}").flatten.join.gsub(/\(cost=\S+ rows=(\S+)\)/, '(rows=\1)')
    DB.add_index :reservations, %i[event_id created_at]
    ROOT.query("ANALYZE TABLE reservations")
    keep.(1600, "index", latest.())
    ROOT.query("DELETE FROM reservations WHERE event_id = #{LECTURE} ORDER BY id DESC LIMIT 200")
    ROOT.query("ANALYZE TABLE reservations")
    keep.(1400, "index", latest.())
    keys = data[:runs].to_h { |run| [[run[:count], run[:way]], run[:explain]["key"]] }
    expect(keys[[1400, "none"]]).to eq "index_reservations_on_event_id"
    expect(keys[[1600, "none"]]).to eq "index_reservations_on_created_at"
    expect(data[:runs]).to all(include(same: true))
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
