# frozen_string_literal: true

require_relative "../measure_app/app"
EventsApp.initialize!
require_relative "searches"
require "json"

ROOT = Mysql2::Client.new(host: "127.0.0.1", port: ENV["LAB_PORT"].to_i, username: "root", password: ENV["LAB_PASSWORD"], database: "rails_lab_recording")
DB = ActiveRecord::Base.connection
ALL = 100_000
START = Time.zone.local(2026, 12, 15)
DAY = Date.new(2027, 7, 2)
CODE = "00040200"

# 統計情報を作成するときに読むページを増やし、見積もりが毎回同じになるようにする。
ROOT.query("SET GLOBAL innodb_stats_persistent_sample_pages = 100000")
ROOT.query("SET GLOBAL innodb_stats_auto_recalc = OFF")
LabTables.create
ActiveRecord::Schema.define do
  add_column :accounts, :member_code, :string
  add_index :reservations, :created_at, name: "by_created_at"
  add_index :reservations, :status, name: "by_status"
end
[Account, Reservation].each(&:reset_column_information)

ROOT.query("CREATE TABLE digits (d INT PRIMARY KEY)")
ROOT.query("INSERT INTO digits VALUES #{(0..9).map { "(#{_1})" }.join(",")}")
NUMBERS = "(SELECT a.d + 10*b.d + 100*c.d + 1000*d.d + 10000*e.d AS n FROM digits a, digits b, digits c, digits d, digits e) numbers"
# 会員10万人。100人に1人は家族会員で、本人のコードの後ろに枝番が付く。
ROOT.query(<<~SQL)
  INSERT INTO accounts (id, email, member_code)
  SELECT n + 1, CONCAT('member', n + 1, '@example.test'), IF(n MOD 100 = 1, CONCAT(LPAD(n - 1, 8, '0'), '-2'), LPAD(n, 8, '0'))
  FROM #{NUMBERS} ORDER BY n
SQL
Event.insert_all!((1..500).map { |id| {id:, organizer_id: 1, title: "イベント#{id}", capacity: 300, closes_at: START, created_at: START, updated_at: START} })
# 1日500件、200日分。100件に1件はキャンセル済み。
ROOT.query(<<~SQL)
  INSERT INTO reservations (id, event_id, account_id, name, source, status, created_at)
  SELECT n + 1, n DIV 200 + 1, n + 1, CONCAT('参加者', LPAD(n + 1, 6, '0')), 'web', IF(n MOD 100 = 0, 'cancelled', 'confirmed'),
    '#{START.utc.strftime("%F %T")}' + INTERVAL FLOOR(n * 172.8) SECOND
  FROM #{NUMBERS} ORDER BY n
SQL
%w[accounts reservations].each { ROOT.query("ANALYZE TABLE #{_1}") }

def handlers = DB.select_rows("SHOW SESSION STATUS LIKE 'Handler_read%'").to_h.transform_values(&:to_i)
def median(values) = values.sort[values.size / 2]
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)
# 比べるSQLを交互に実行し、それぞれの中央値を求める。ほかの処理の影響が片方だけに偏らないようにする。
def race(searches)
  sqls = searches.transform_values { _1.is_a?(String) ? _1 : _1.to_sql }
  times = sqls.transform_values { [] }
  21.times { sqls.each { |key, sql| t = clock; DB.select_rows(sql); times[key] << clock - t } }
  searches.to_h { |key, search| [key, examine(search).merge(ms: (median(times[key]) * 1000).round(1))] }
end
def examine(search)
  sql = search.is_a?(String) ? search : search.to_sql
  # テーブルの定義を読み込む処理が数に入らないように、先に1回実行する。
  DB.select_rows(sql)
  before = handlers
  ids = DB.select_rows(sql).map(&:first)
  after = handlers
  row = DB.select_all("EXPLAIN #{sql}").to_a.first
  warnings = DB.select_rows("SHOW WARNINGS").filter_map { |level, _, message| message if level == "Warning" }
  {sql: sql.delete("`").sub(/\ASELECT \w+\.\*/, "SELECT *").gsub(/\b(?:accounts|reservations)\.(?=\w)/, ""), returned: ids.size,
   explain: row.slice("type", "key", "rows", "filtered", "Extra").compact, warnings:,
   reads: after.to_h { |k, v| [k.delete_prefix("Handler_read_"), v - before[k]] }.reject { |_, v| v.zero? }, ids:}
end

RSpec.describe "インデックスが使われない条件", order: :defined do
  data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: DB.select_value("SELECT VERSION()"), total: ALL}
  # 見つかった予約の番号は比べるときだけ使い、記録には残さない。
  keep = ->(run) { run.except(:ids) }

  it "日付に変換した条件と、日時の範囲の条件を比べる" do
    runs = race(date: ByDate.received_on(DAY), range: ByRange.received_on(DAY))
    data[:day] = runs.transform_values(&keep).merge(both: (runs[:date][:ids] & runs[:range][:ids]).size)
    data[:first] = runs.transform_values { |run| Reservation.where(id: run[:ids]).minimum(:created_at).in_time_zone.strftime("%-m月%-d日 %-H:%M") }
    data[:last] = runs.transform_values { |run| Reservation.where(id: run[:ids]).maximum(:created_at).in_time_zone.strftime("%-m月%-d日 %-H:%M") }
    expect(runs[:date][:explain]["key"]).to be_nil
  end

  it "メールアドレスだけにインデックスがある場合と、会員コードにもある場合" do
    one = race(one: Account.with_code_or_email(CODE))
    DB.add_index :accounts, :member_code, name: "by_member_code"
    ROOT.query("ANALYZE TABLE accounts")
    data[:either] = one.merge(race(both: Account.with_code_or_email(CODE))).transform_values(&keep)
    expect(data[:either][:one][:explain]["key"]).to be_nil
  end

  it "会員コードを数値と比べた場合と、文字列と比べた場合" do
    runs = race(number: TYPED, string: Account.where(member_code: CODE))
    data[:code] = runs.transform_values { |run| keep.(run).merge(codes: Account.where(id: run[:ids]).order(:id).pluck(:member_code)) }
    expect(data[:code][:number][:explain]["key"]).to be_nil
    # Railsに数値を渡した場合
    data[:rails] = {
      column: Account.where(member_code: CODE.to_i), placeholder: Account.where("member_code = ?", CODE.to_i)
    }.transform_values { examine(_1).slice(:sql, :returned, :explain) }
  end

  it "ほとんどの行が当てはまる条件と、少ない行だけが当てはまる条件" do
    %w[confirmed cancelled].each do |status|
      found = Reservation.where(status:)
      data[status] = race(used: found, without: found.optimizer_hints("NO_INDEX(reservations by_status)")).transform_values(&keep)
      expect(data[status][:without][:explain]["key"]).to be_nil
    end
    expect(data["confirmed"][:used][:ms]).to be > data["confirmed"][:without][:ms]
    expect(data["cancelled"][:used][:ms]).to be < data["cancelled"][:without][:ms]
  end

  it "日付に変換した結果にインデックスを張る" do
    DB.add_index :reservations, "(DATE(created_at))", name: "by_created_date"
    ROOT.query("ANALYZE TABLE reservations")
    data[:functional] = keep.(race(date: ByDate.received_on(DAY))[:date])
    expect(data[:functional][:explain]["key"]).to eq "by_created_date"
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
