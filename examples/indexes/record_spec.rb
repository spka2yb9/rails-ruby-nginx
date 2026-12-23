# frozen_string_literal: true

require_relative "../measure_app/app"
EventsApp.initialize!
require_relative "imported"
require_relative "erase"
require_relative "migration"
require "json"

ROOT = Mysql2::Client.new(host: "127.0.0.1", port: ENV["LAB_PORT"].to_i, username: "root", password: ENV["LAB_PASSWORD"], database: "rails_lab_recording")
DB = ActiveRecord::Base.connection
ActiveRecord::Migration.verbose = false
def ask(sql) = ROOT.query(sql, as: :array).to_a

# 統計情報を作成するときに読むページを増やし、見積もりが毎回同じになるようにする。
ROOT.query("SET GLOBAL innodb_stats_persistent_sample_pages = 100000")
ROOT.query("SET GLOBAL innodb_stats_auto_recalc = OFF")
ROOT.query("SET GLOBAL innodb_monitor_enable = 'icp_%'")
ROOT.query("SET GLOBAL innodb_monitor_enable = 'log_%'")
LabTables.create
ActiveRecord::Schema.define { add_column :reservations, :note, :text }
Reservation.reset_column_information

START = Time.zone.local(2026, 12, 15)
SINCE = Time.zone.local(2027, 6, 26)
FINISHED = 100 # 終了したイベントのIDは1から100まで
ALL = 100_000
Account.insert_all!((1..1000).map { |id| {id:, email: "member#{id}@example.test"} })
Event.insert_all!((1..501).map { |id| {id:, organizer_id: 1, title: "イベント#{id}", capacity: 300, closes_at: START, created_at: START, updated_at: START} })
# 1日500件、200日分。10件に1件はCSVからインポートした予約で、100件ずつ同じ日時になる。
ROOT.query("CREATE TABLE digits (d INT PRIMARY KEY)")
ROOT.query("INSERT INTO digits VALUES #{(0..9).map { "(#{_1})" }.join(",")}")
ROOT.query(<<~SQL)
  INSERT INTO reservations (id, event_id, account_id, name, source, status, created_at, note)
  SELECT n + 1, n DIV 200 + 1, n MOD 1000 + 1, CONCAT('参加者', LPAD(n + 1, 6, '0')),
    CASE WHEN n MOD 10 = 0 THEN 'csv' WHEN n MOD 20 = 1 THEN 'host' WHEN n MOD 20 = 2 THEN 'api' ELSE 'web' END,
    IF(n MOD 100 = 0, 'cancelled', 'confirmed'),
    '#{START.utc.strftime("%F %T")}' + INTERVAL IF(n MOD 10 = 0, n DIV 1000 * 172800, FLOOR(n * 172.8)) SECOND,
    REPEAT('双眼鏡を借りたい。', 4)
  FROM (SELECT a.d + 10*b.d + 100*c.d + 1000*d.d + 10000*e.d AS n FROM digits a, digits b, digits c, digits d, digits e) numbers ORDER BY n
SQL
ROOT.query("ANALYZE TABLE reservations")

SETS = {none: [], source: %w[source], created_at: %w[created_at], time_first: %w[created_at source], source_first: %w[source created_at], covering: %w[source created_at name]}.freeze
def with_index(columns)
  DB.add_index(:reservations, columns, name: "by_#{columns.join("_")}") if columns.any?
  ROOT.query("ANALYZE TABLE reservations")
  yield
ensure
  DB.remove_index(:reservations, name: "by_#{columns.join("_")}") if columns.any?
end

def handlers = DB.select_rows("SHOW SESSION STATUS LIKE 'Handler_read%'").to_h.transform_values(&:to_i)
def icp = ask("SELECT name, count FROM information_schema.innodb_metrics WHERE name LIKE 'icp%'").to_h
# インデックスのエントリを読んだ数と、テーブルの行を読んだ数を調べる。
def reads
  before, icp_before = handlers, icp
  value = yield
  after, icp_after = handlers, icp
  seen = after.to_h { |k, v| [k.delete_prefix("Handler_read_"), v - before[k]] }.reject { |_, v| v.zero? }
  tried = icp_after["icp_attempts"] - icp_before["icp_attempts"]
  [value, seen, tried]
end
def explain(sql)
  row = DB.select_all("EXPLAIN #{sql}").to_a.first
  row.slice("type", "key", "key_len", "rows", "filtered", "Extra").compact
end
def analyze(sql)
  DB.select_value("EXPLAIN ANALYZE #{sql}").delete("`").gsub("rails_lab_recording.", "").gsub(/\(cost=[\d.e+]+(?:\.\.[\d.e+]+)? rows=([\d.e+]+)\)/) { "(rows=#{$1.to_f.round})" }
    .gsub(/actual time=[\d.e+-]+ rows=([\d.e+]+) loops=(\d+)/) { "actual rows=#{$1.to_f.round}" }.rstrip
end

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: DB.select_value("SELECT VERSION()"), total: ALL}

RSpec.describe "検索条件に合うインデックスを設計する", order: :defined do
  it "インデックスを変えて、同じ検索の実行計画と読んだ件数を比べる" do
    searches = {
      list: Reservation.imported_since(SINCE).select(:id, :created_at, :name),
      count: Reservation.where(source: "csv", created_at: SINCE..).select("COUNT(*)")
    }
    data[:sql] = searches.transform_values { _1.to_sql.delete("`") }
    data[:plans] = SETS.to_h do |key, columns|
      [key, with_index(columns) do
        searches.to_h do |name, relation|
          sql = relation.to_sql
          value, seen, tried = reads { DB.select_rows(sql) }
          [name, {explain: explain(sql), analyze: analyze(sql), returned: value.size, reads: seen, icp: tried, value: name == :count ? value.dig(0, 0) : nil}.compact]
        end
      end]
    end
  end

  it "ページを進めて、読んだ件数を比べる" do
    with_index(SETS[:source_first]) do
      ordered = Reservation.where(source: "csv").order(created_at: :desc, id: :desc).to_a
      data[:csv] = ordered.size
      data[:pages] = PAGES.to_h do |way, page|
        [way, [1, 10, 100, 500].to_h do |number|
          last = ordered[(number - 1) * 20 - 1] if number > 1
          relation = way == :offset || number > 1 ? page.call(number, last) : PAGES[:offset].call(1, nil)
          rows, seen, tried = reads { relation.load.to_a }
          [number, {ids: rows.map(&:id).values_at(0, -1), right: rows == ordered[(number - 1) * 20, 20], reads: seen, icp: tried}]
        end]
      end
      data[:page_sql] = PAGES.to_h { |way, page| [way, page.call(500, ordered[-21]).to_sql.delete("`")] }
      data[:page_plan] = {pair: explain(PAGES[:pair].call(500, ordered[-21]).to_sql), cursor: explain(PAGES[:cursor].call(500, ordered[-21]).to_sql)}
    end
  end

  it "1ページ目を表示した後に、予約の追加とキャンセルが入る" do
    at = Time.zone.local(2027, 7, 3, 12)
    rows = 8.times.map { |i| {id: 200_001 + i, event_id: 501, account_id: i + 1, name: "参加者#{i + 1}", created_at: at + i.minutes} }
    list = Reservation.confirmed.where(event_id: 501).order(created_at: :desc, id: :desc)
    label = ->(tickets) { tickets.map { _1.name.delete_prefix("参加者").to_i } }
    data[:moving] = %w[added cancelled].to_h do |change|
      [change, %i[offset cursor].to_h do |way|
        pages = nil
        Reservation.transaction do
          Reservation.insert_all!(rows)
          first = list.limit(3).to_a
          if change == "added" then Reservation.insert!({id: 200_020, event_id: 501, account_id: 9, name: "参加者9", created_at: at + 9.minutes})
          else Reservation.where(id: first[1].id).update_all(status: "cancelled")
          end
          second = way == :offset ? list.limit(3).offset(3) : list.older_than(first.last).limit(3)
          pages = [label.(first), label.(second)]
          raise ActiveRecord::Rollback
        end
        [way, pages]
      end]
    end
  end

  it "インデックスを増やして、書き込み量を比べる" do
    lsn = -> { ask("SELECT count FROM information_schema.innodb_metrics WHERE name = 'log_lsn_current'").dig(0, 0).to_i }
    sizes = lambda do
      ROOT.query("ANALYZE TABLE reservations")
      ask("SELECT index_name, stat_value FROM mysql.innodb_index_stats WHERE table_name = 'reservations' AND stat_name = 'size'").to_h
    end
    # 前の処理がバックグラウンドで行う書き込みが止まってから計測する。
    quiet = lambda do
      same = 0
      last = lsn.call
      100.times do
        sleep 0.1
        now = lsn.call
        same = now == last ? same + 1 : 0
        last = now
        break if same == 5
      end
    end
    # 実行ごとに数十バイト変わるので、10KB単位に丸める。
    written = lambda do |&work|
      size = nil
      quiet.call
      Reservation.transaction do
        before = lsn.call
        work.call
        size = ((lsn.call - before) / 10_000.0).round * 10
        raise ActiveRecord::Rollback
      end
      size
    end
    at = Time.zone.local(2027, 7, 3, 12)
    rows = Array.new(1000) { |i| {id: 300_000 + i, event_id: i % 500 + 1, account_id: i + 1, name: "参加者#{300_000 + i}", source: %w[web csv][i % 2], created_at: START + (i * 7919 % 200).days} }
    more = {one: [%w[source created_at]], cover: [%w[source created_at name]], four: [%w[source created_at], %w[source created_at name], %w[status created_at], %w[name]]}
    data[:writes] = {base: [], **more}.to_h do |key, indexes|
      indexes.each { DB.add_index(:reservations, _1, name: "by_#{_1.join("_")}") }
      result = {indexes: indexes.map { _1.join(", ") }, pages: sizes.call,
        insert: written.call { Reservation.insert_all!(rows) },
        rename: written.call { Reservation.where(id: 1..1000).update_all("name = CONCAT(name, '改')") },
        cancel: written.call { Reservation.where(id: 1..1000).update_all(status: "cancelled") }}
      indexes.each { DB.remove_index(:reservations, name: "by_#{_1.join("_")}") }
      [key, result]
    end
  end

  it "重複したインデックスを探し、削除する前に無効にする" do
    DB.add_index(:reservations, %i[event_id created_at], name: "by_event_id_created_at")
    data[:redundant] = ask("SELECT redundant_index_name, redundant_index_columns, dominant_index_name, dominant_index_columns FROM sys.schema_redundant_indexes WHERE table_schema = 'rails_lab_recording' AND table_name = 'reservations'").map { |r| r.map { _1.delete("`") } }
    sql = Reservation.where(event_id: 12).to_sql
    data[:hidden] = {before: explain(sql)["key"]}
    HideEventIndexOnReservations.new.up
    data[:hidden][:after] = explain(sql)["key"]
    data[:hidden][:rows] = explain(sql)["rows"]
    HideEventIndexOnReservations.new.down
    # event_id から始まるインデックスがほかにあれば、外部キーのためのインデックスを削除できる。
    DB.remove_index(:reservations, name: "index_reservations_on_event_id")
    data[:replaced] = DB.foreign_keys(:reservations).map(&:to_table).sort
    DB.add_index(:reservations, :event_id)
    DB.remove_index(:reservations, name: "by_event_id_created_at")
    begin
      DB.remove_index(:reservations, name: "index_reservations_on_event_id")
    rescue ActiveRecord::StatementInvalid => e
      data[:needed] = e.message.delete("`")
    end
    AddImportedIndexToReservations.new.change
    data[:added] = DB.indexes(:reservations).map(&:name).include?("index_reservations_on_source_and_created_at")
    DB.remove_index(:reservations, %i[source created_at])
  end

  it "大量の行をバッチ処理する" do
    finished = Reservation.where(event_id: 1..FINISHED)
    small = finished.where(event_id: 1..20)
    data[:target] = small.count
    data[:erase] = ERASERS.to_h do |way, erase|
      steps, left, blocks = [], nil, nil
      Reservation.transaction do
        seen = ->(e) { steps << [e.payload[:sql][/\A(SELECT|UPDATE)/], e.payload[:row_count].to_i, e.payload[:affected_rows].to_i] if %w[Reservation\ Ids Reservation\ Update\ All Reservation\ Pluck].include?(e.payload[:name]) }
        ActiveSupport::Notifications.subscribed(seen, "sql.active_record") { erase.call(small) }
        left = small.where.not(note: nil).count
        blocks = small.pluck(:id, :note).group_by { |id, _| (id - 1) / 1000 }.sort.map { |_, rows| rows.count(&:last) }
        raise ActiveRecord::Rollback
      end
      [way, {steps:, left:, blocks:}]
    end
    data[:exported] = finished.count
    data[:exports] = EXPORTS.to_h do |way, export|
      batches, models, csv = [], [], []
      seen = ->(e) { e.name.start_with?("sql") ? batches << e.payload[:row_count] : models << e.payload[:record_count] }
      ActiveSupport::Notifications.subscribed(seen, /\A(sql|instantiation)\.active_record/) { export.call(finished.spawn, csv) }
      expect(csv.size).to eq(finished.count)
      [way, {queries: batches.size, most: batches.max, models: models.sum, held: models.max || 0}]
    end
    log = StringIO.new
    ActiveRecord::Base.logger, old = Logger.new(log), ActiveRecord::Base.logger
    first = finished.order(created_at: :desc).find_each(batch_size: 1000).first
    ActiveRecord::Base.logger = old
    data[:order] = {message: log.string[/Scoped order[^\n]*/], first: first.id}
    data[:sorted] = finished.in_batches(of: 1000, cursor: [:created_at, :id], order: :desc).first.pluck(:created_at, :id).max.last
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
