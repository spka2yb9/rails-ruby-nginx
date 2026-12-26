# frozen_string_literal: true

# 主キーだけが違う5つのテーブルに同じ30万件を追加し、時間、大きさ、ページの使われ方を比べる。
require "bundler/setup"
require "active_support/all"
require "active_record"
require "json"
require "securerandom"

TOTAL = 300_000
STEP = 50_000
ActiveRecord::Base.establish_connection(adapter: "mysql2", host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "root",
                                        password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording", encoding: "utf8mb4")
DB = ActiveRecord::Base.lease_connection

# UUID v7 の先頭の12桁は時刻。1件ごとに1ミリ秒進んだときの値を作る。
START = Time.utc(2027, 6, 1).to_i * 1000
def v7(i) = SecureRandom.uuid_v7.sub(/\A.{13}/) { format("%012x", START + i).insert(8, "-") }
def binary(uuid) = "x'#{uuid.delete("-")}'"
KINDS = {
  number: ["id BIGINT NOT NULL AUTO_INCREMENT", ->(_) { [] }],
  public: ["id BIGINT NOT NULL AUTO_INCREMENT, public_id VARCHAR(36) NOT NULL UNIQUE", ->(_) { ["'#{SecureRandom.uuid}'"] }],
  v4_text: ["id VARCHAR(36) NOT NULL", ->(_) { ["'#{SecureRandom.uuid}'"] }],
  v4: ["id BINARY(16) NOT NULL", ->(_) { [binary(SecureRandom.uuid)] }],
  v7: ["id BINARY(16) NOT NULL", ->(i) { [binary(v7(i))] }]
}.freeze

def status(name) = DB.select_one("SHOW GLOBAL STATUS LIKE '#{name}'")["Value"].to_i
def splits = DB.select_value("SELECT COUNT FROM information_schema.INNODB_METRICS WHERE NAME = 'index_page_splits'").to_i
def clock
  started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  yield
  ((Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000).round
end
def create(table, id)
  DB.execute(<<~SQL)
    CREATE TABLE #{table} (
      #{id}, event_id BIGINT NOT NULL, account_id BIGINT NOT NULL, name VARCHAR(255) NOT NULL,
      source VARCHAR(255) NOT NULL DEFAULT 'web', status VARCHAR(255) NOT NULL DEFAULT 'confirmed',
      created_at DATETIME(6) NOT NULL, PRIMARY KEY (id), KEY by_event (event_id), KEY by_account (account_id)
    )
  SQL
end
def inserts(table, value, count)
  random = Random.new(83)
  (1..count).each_slice(1000).map do |numbers|
    rows = numbers.map do |i|
      columns = value.(i) + [random.rand(1..5000), random.rand(1..100_000), "'参加者#{i}'", "'web'", "'confirmed'", "NOW(6)"]
      "(#{columns.join(",")})"
    end
    names = {1 => "id", 2 => "public_id"}.values_at(*(value.(1).empty? ? [] : [table.end_with?("public") ? 2 : 1]))
    "INSERT INTO #{table} (#{[*names, "event_id, account_id, name, source, status, created_at"].join(", ")}) VALUES #{rows.join(",")}"
  end
end

DB.execute("SET GLOBAL innodb_monitor_enable = 'index_page_splits'")
DB.execute("SET SESSION information_schema_stats_expiry = 0")
data = {mysql: DB.select_value("SELECT VERSION()"), ruby: RUBY_VERSION, total: TOTAL, step: STEP,
        pool: DB.select_value("SELECT @@innodb_buffer_pool_size").to_i, page: DB.select_value("SELECT @@innodb_page_size").to_i, kinds: {}}
KINDS.each do |kind, (id, value)|
  table = "rows_#{kind}"
  create(table, id)
  sqls = inserts(table, value, TOTAL)
  before = {splits:, reads: status("Innodb_buffer_pool_reads")}
  steps = sqls.each_slice(STEP / 1000).map { |part| clock { part.each { |sql| DB.execute(sql) } } }
  after = {splits: splits - before[:splits], reads: status("Innodb_buffer_pool_reads") - before[:reads]}
  DB.execute("ANALYZE TABLE #{table}")
  size = DB.select_one("SELECT DATA_LENGTH AS data, INDEX_LENGTH AS indexes FROM information_schema.TABLES WHERE TABLE_NAME = '#{table}'")
  pages = DB.select_rows("SELECT index_name, stat_value FROM mysql.innodb_index_stats WHERE table_name = '#{table}' AND stat_name = 'n_leaf_pages'").to_h
  data[:kinds][kind] = {ms: steps.sum, steps:, **size.symbolize_keys, pages:, **after}
end

# 5,000件だけのテーブルを作り、行を保存している1ページ16KBのうち、何％を使っているかを調べる。ページ4は、ほかのページの場所だけを持つ。
data[:small] = 5_000
data[:fill] = KINDS.to_h do |kind, (id, value)|
  table = "small_#{kind}"
  create(table, id)
  inserts(table, value, data[:small]).each { |sql| DB.execute(sql) }
  used = DB.select_values(<<~SQL)
    SELECT DATA_SIZE FROM information_schema.INNODB_BUFFER_PAGE
    WHERE TABLE_NAME = '`rails_lab_recording`.`#{table}`' AND INDEX_NAME = 'PRIMARY' AND PAGE_TYPE = 'INDEX' AND PAGE_NUMBER > 4
    ORDER BY PAGE_NUMBER
  SQL
  [kind, used.map { |bytes| (100.0 * bytes / data[:page]).round }]
end

# 続けて2つずつ作ったUUID
data[:examples] = {v4: Array.new(2) { SecureRandom.uuid }, v7: [v7(1), v7(2)]}

# 主キーがINTのテーブルで、番号の上限に達したとき
DB.execute("CREATE TABLE old_logins (id INT NOT NULL AUTO_INCREMENT PRIMARY KEY, account_id BIGINT NOT NULL)")
DB.execute("INSERT INTO old_logins (id, account_id) VALUES (2147483647, 1)")
begin
  DB.execute("INSERT INTO old_logins (account_id) VALUES (2)")
rescue ActiveRecord::ActiveRecordError => e
  data[:int_limit] = e.message.delete_prefix("Mysql2::Error: ")
end
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
