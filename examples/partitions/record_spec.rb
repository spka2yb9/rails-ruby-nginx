# frozen_string_literal: true

# 12か月分60万件の検索の記録から、古い半年分を3つの方法で削除して比べる。
require "bundler/setup"
require "active_support/all"
require "active_record"
require "json"
require "stringio"

Time.zone = "Tokyo"
ActiveRecord::Migration.verbose = false
CONFIG = {adapter: "mysql2", host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "root", password: ENV.fetch("LAB_PASSWORD"),
          database: "rails_lab_recording", encoding: "utf8mb4"}.freeze
ActiveRecord::Base.establish_connection(CONFIG)
class SearchLog < ActiveRecord::Base
end
require_relative "search_log_partitions"
require_relative "create_search_logs"
require_relative "purge"

DB = ActiveRecord::Base.lease_connection
MONTHS = (0..11).map { |n| Date.new(2026, 7).next_month(n) }
PER_MONTH = 50_000
WORDS = %w[星 天体 写真 AI Rails 陶芸 ヨガ 親子 登山 天文].freeze

def clock
  started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  value = yield
  [value, ((Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000).round(1)]
end
def fill(table)
  DB.execute("SET SESSION cte_max_recursion_depth = #{PER_MONTH}")
  MONTHS.each_with_index do |month, m|
    from = month.in_time_zone.utc
    step = (month.next_month.in_time_zone.utc - from) / PER_MONTH
    DB.execute(<<~SQL)
      INSERT INTO #{table} (words, hits, created_at)
      WITH RECURSIVE n AS (SELECT 0 AS i UNION ALL SELECT i + 1 FROM n WHERE i < #{PER_MONTH - 1})
      SELECT ELT(1 + (i * 7 + #{m}) MOD #{WORDS.size}, #{WORDS.map { "'#{_1}'" }.join(", ")}), (i * 13) MOD 40,
             '#{from.to_fs(:db)}' + INTERVAL FLOOR(i * #{step}) SECOND FROM n
    SQL
  end
  DB.execute("ANALYZE TABLE #{table}")
end
def plain(table, rows: nil)
  DB.execute("CREATE TABLE #{table} (id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, words VARCHAR(255) NOT NULL, hits INT NOT NULL, created_at DATETIME(6) NOT NULL, KEY by_time (created_at))")
  rows ? DB.execute("INSERT INTO #{table} SELECT * FROM #{rows}") : fill(table)
end
# テーブルのファイルの大きさ。パーティションは1つずつ別のファイルになる。
def file_size(table)
  DB.select_value("SELECT SUM(FILE_SIZE) FROM information_schema.INNODB_TABLESPACES WHERE NAME = 'rails_lab_recording/#{table}' OR NAME LIKE 'rails\\_lab\\_recording/#{table}#p#%'").to_i
end
# ブロックの中で search_logs に対して実行したSQL。長い IN は最初の3つだけを残す。
def sqls_of
  sqls = []
  watcher = ActiveSupport::Notifications.subscribe("sql.active_record") { |event| sqls << event.payload[:sql] if event.payload[:sql].match?(/search_logs/) && event.payload[:name] != "SCHEMA" }
  value = yield
  [value, sqls.map { |sql| sql.delete("`").gsub("search_logs.", "").gsub(/IN \((\d+, \d+, \d+),[^)]+\)/, 'IN (\1, …)') }]
ensure
  ActiveSupport::Notifications.unsubscribe(watcher)
end
# テーブルを作り直した後に、カラムと主キーの情報を読み直す。
def reload_columns
  SearchLog.reset_column_information
  SearchLog.reset_primary_key
end
def refused
  yield
  raise "エラーになりませんでした"
rescue ActiveRecord::StatementInvalid => e
  e.message.delete_prefix("Mysql2::Error: ")
end
# 削除している間、別の接続から20ミリ秒ごとに1件ずつ追加し、いちばん長い待ち時間を返す。
def while_searching(table)
  stop = false
  waits = []
  writer = Thread.new do
    other = Mysql2::Client.new(CONFIG.except(:adapter))
    until stop
      waits << clock { other.query("INSERT INTO #{table} (words, hits, created_at) VALUES ('星', 3, '2027-06-30 03:00:00')") }.last
      sleep 0.02
    end
  end
  sleep 0.3
  _, ms = clock { yield }
  stop = true
  writer.join
  {ms: ms.round, wait: waits.max.round, inserted: waits.size}
end

RSpec.describe "検索の記録の削除とパーティション", order: :defined do
  data = {mysql: DB.select_value("SELECT VERSION()"), rails: ActiveRecord.version.to_s, months: MONTHS.size, per_month: PER_MONTH, total: MONTHS.size * PER_MONTH}

  it "1回のDELETEで古い半年分を削除する" do
    plain("search_logs")
    plain("spare", rows: "search_logs")
    reload_columns
    before = file_size("search_logs")
    result, sqls = sqls_of { while_searching("search_logs") { SearchLog.where(created_at: ...Time.zone.local(2027, 1)).delete_all } }
    expect(SearchLog.where(created_at: ...Time.zone.local(2027, 1)).count).to eq(0)
    data[:ways] = {delete: {before:, after: file_size("search_logs"), sqls:, **result}}
    biggest = DB.select_rows(File.read(File.join(__dir__, "table_sizes.sql")))
    expect(biggest.map(&:first)).to contain_exactly("search_logs", "spare")
  end

  it "1,000行ずつ削除する" do
    DB.execute("DROP TABLE search_logs")
    DB.execute("RENAME TABLE spare TO search_logs")
    reload_columns
    before = file_size("search_logs")
    result, sqls = sqls_of { while_searching("search_logs") { Purge.batches } }
    expect(SearchLog.where(created_at: ...Time.zone.local(2027, 1)).count).to eq(0)
    data[:ways][:batches] = {before:, after: file_size("search_logs"), sqls: sqls.first(2), times: sqls.grep(/\ADELETE/).size, **result}
    DB.execute("RENAME TABLE search_logs TO batched")
  end

  it "パーティションを作り、半年分をまとめて削除する" do
    data[:key_error] = refused { DB.execute("CREATE TABLE wrong (id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, created_at DATETIME(6) NOT NULL) PARTITION BY RANGE COLUMNS (created_at) (PARTITION p202607 VALUES LESS THAN ('2026-07-31 15:00:00'))") }
    DB.execute("CREATE TABLE reservations (id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY)")
    DB.execute("CREATE TABLE booking_changes (id BIGINT NOT NULL AUTO_INCREMENT, reservation_id BIGINT NOT NULL, created_at DATETIME(6) NOT NULL, PRIMARY KEY (id, created_at), FOREIGN KEY (reservation_id) REFERENCES reservations (id))")
    data[:foreign_key_error] = refused { DB.execute("ALTER TABLE booking_changes PARTITION BY RANGE COLUMNS (created_at) (PARTITION p202607 VALUES LESS THAN ('2026-07-31 15:00:00'))") }

    CreateSearchLogs.migrate(:up)
    reload_columns
    fill("search_logs")
    expect(SearchLog.count).to eq(data[:total])
    data[:created] = DB.select_one("SHOW CREATE TABLE search_logs")["Create Table"]
    before = file_size("search_logs")
    data[:partitions] = DB.select_rows("SELECT PARTITION_NAME, PARTITION_DESCRIPTION, TABLE_ROWS FROM information_schema.PARTITIONS WHERE TABLE_NAME = 'search_logs' ORDER BY PARTITION_ORDINAL_POSITION")
    names = MONTHS.first(6).map { SearchLogPartitions.name(_1) }
    data[:unique_error] = refused { DB.execute("ALTER TABLE search_logs ADD UNIQUE (words)") }

    plan = ->(sql) { DB.select_one("EXPLAIN #{sql}").slice("partitions", "type", "rows") }
    june = SearchLog.where(created_at: Time.zone.local(2027, 6).all_month)
    data[:plans] = {month: plan.(june.to_sql), id: plan.(SearchLog.where(id: 5).to_sql), words: plan.(SearchLog.where(words: "天文").to_sql)}

    result, sqls = sqls_of { while_searching("search_logs") { DB.execute("ALTER TABLE search_logs DROP PARTITION #{names.join(", ")}") } }
    expect(SearchLog.where(created_at: ...Time.zone.local(2027, 1)).count).to eq(0)
    data[:ways][:drop] = {before:, after: file_size("search_logs"), sqls:, **result}
  end

  it "Railsから複合主キーのテーブルを使う" do
    log = SearchLog.find_by(id: 500_001)
    _, sqls = sqls_of { SearchLog.find([log.id_value, log.created_at]).update!(hits: 1) }
    data[:composite] = {primary_key: SearchLog.primary_key, id: log.id.inspect, sqls:}
    only_id = begin
      SearchLog.find(log.id_value)
    rescue ActiveRecord::RecordNotFound, ArgumentError, TypeError => e
      "#{e.class}: #{e.message.lines.first.strip}"
    end
    data[:composite][:only_id] = only_id
  end

  it "翌月のパーティションがないときと、毎月の処理" do
    data[:no_partition] = refused { DB.execute("INSERT INTO search_logs (words, hits, created_at) VALUES ('星', 3, '2027-08-31 15:00:00')") }
    before = SearchLogPartitions.current
    _, ms = clock { SearchLogPartitions.rotate(Date.new(2028, 2, 1)) }
    after = SearchLogPartitions.current
    SearchLogPartitions.rotate(Date.new(2028, 2, 1))
    expect(SearchLogPartitions.current).to eq(after)
    data[:rotated] = {added: after - before, dropped: before - after}
    data[:rotated_ms] = ms
  end

  it "schema.rb と集計用のテーブル" do
    dumped = StringIO.new
    ActiveRecord::SchemaDumper.dump(ActiveRecord::Base.connection_pool, dumped)
    data[:schema] = dumped.string[/^  create_table "search_logs".+?^  end/m]
    kept = SearchLogPartitions.current
    CreateSearchLogs.migrate(:down)
    ActiveRecord::Schema.define { instance_eval(data[:schema]) }
    expect(SearchLogPartitions.current).to eq(kept) # schema.rb から作ったテーブルにも、同じパーティションがある。
    DB.execute("CREATE TABLE search_word_months (month DATE NOT NULL, words VARCHAR(255) NOT NULL, searches INT NOT NULL, PRIMARY KEY (month, words))")
    month = "DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+09:00'), '%Y-%m-01')"
    DB.execute("INSERT INTO search_word_months SELECT #{month} AS month, words, COUNT(*) FROM batched GROUP BY month, words")
    raw = "SELECT #{month} AS month, COUNT(*) AS searches FROM batched GROUP BY month ORDER BY month"
    summed = "SELECT month, SUM(searches) AS searches FROM search_word_months GROUP BY month ORDER BY month"
    # 短い時間なので、5回の中央値を残す。
    results = [raw, summed].map do |sql|
      runs = Array.new(5) { clock { DB.select_rows(sql).map { |m, n| [m.to_s, n.to_i] } } }
      [runs.first.first, runs.map(&:last).sort[2]]
    end
    expect(results[0].first).to eq(results[1].first)
    data[:summary] = {rows: DB.select_value("SELECT COUNT(*) FROM batched"), summed: DB.select_value("SELECT COUNT(*) FROM search_word_months"), raw_ms: results[0].last, summed_ms: results[1].last}
  end

  after(:all) { File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n") }
end
