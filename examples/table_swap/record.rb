# frozen_string_literal: true

# 申し込みを続けながら booking_changes の型を変更し、2つの方法で申し込みの待ち時間を比べる。
require "bundler/setup"
require "active_support/all"
require "active_record"
require "json"
require "open3"
require "stringio"
module Rails
  def self.env = ActiveSupport::StringInquirer.new("production")
end
require_relative "change_reason"
require_relative "../event_words/catalog"

Time.zone = "Tokyo"
ActiveRecord::Migration.verbose = false
CONFIG = {adapter: "mysql2", host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "root", password: ENV.fetch("LAB_PASSWORD"),
          database: "rails_lab_recording", encoding: "utf8mb4"}.freeze
ActiveRecord::Base.establish_connection(CONFIG)
DB = ActiveRecord::Base.lease_connection
CHANGES = 600_000
EVERY = 0.1

def now = Process.clock_gettime(Process::CLOCK_MONOTONIC)
def connect = Mysql2::Client.new(CONFIG.except(:adapter))
DB.execute("SET SESSION cte_max_recursion_depth = #{CHANGES}")
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table(:accounts) { |t| t.string :email, null: false }
  create_table(:events) { |t| t.string :title, null: false; t.text :description, null: false }
  create_table :reservations do |t|
    t.references :event, null: false, foreign_key: true
    t.references :account, null: false, foreign_key: true
    t.string :name, null: false
    t.string :status, null: false, default: "confirmed"
    t.datetime :created_at, null: false
  end
  create_table :booking_changes do |t|
    t.references :reservation, null: false, foreign_key: true
    t.references :actor, null: false, foreign_key: {to_table: :accounts}
    t.string :action, null: false
    t.string :reason
    t.datetime :created_at, null: false
  end
end
numbers = ->(count) { "WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < #{count})" }
DB.execute("INSERT INTO accounts (email) #{numbers.(2000)} SELECT CONCAT('member', i, '@example.test') FROM n")
rows = Catalog.rows(50_000).map { |r| "(#{r[:id]}, #{DB.quote(r[:title])}, #{DB.quote(r[:description])})" }
rows.each_slice(2000) { |part| DB.execute("INSERT INTO events (id, title, description) VALUES #{part.join(",")}") }
DB.execute("INSERT INTO reservations (event_id, account_id, name, created_at) #{numbers.(100_000)} SELECT 1 + i MOD 50000, 1 + i MOD 2000, CONCAT('参加者', i), NOW(6) FROM n")
DB.execute("INSERT INTO booking_changes (reservation_id, actor_id, action, created_at) #{numbers.(CHANGES)} SELECT 1 + i MOD 100000, 1 + i MOD 2000, 'booked', NOW(6) FROM n")
%w[events reservations booking_changes].each { |table| DB.execute("ANALYZE TABLE #{table}") }

# 0.1秒ごとに1件ずつ、別々のコネクションで申し込む。前の申し込みが終わるのを待たない。
SPARE = Array.new(12) { connect }
def book(db)
  db.query("BEGIN")
  db.query("SELECT id FROM events WHERE id = 12 FOR UPDATE")
  db.query("INSERT INTO reservations (event_id, account_id, name, created_at) VALUES (12, 7, '参加者', NOW(6))")
  db.query("INSERT INTO booking_changes (reservation_id, actor_id, action, created_at) VALUES (LAST_INSERT_ID(), 7, 'booked', NOW(6))")
  db.query("COMMIT")
end
def while_booking
  started = now
  stop = false
  bookings = Queue.new
  clock = Thread.new do
    until stop
      bookings << Thread.new do
        from = now
        db = SPARE.pop || connect
        book(db)
        SPARE << db
        [from - started, now - started].map { |t| (t * 1000).round }
      rescue Mysql2::Error => e
        [from - started, now - started].map { |t| (t * 1000).round } + [e.message]
      end
      sleep EVERY
    end
  end
  sleep 1
  from = now
  value = yield
  to = now
  sleep 1
  stop = true
  clock.join
  results = Array.new(bookings.size) { bookings.pop.value }
  waits = results.map { |a, b| b - a }
  [{from: ((from - started) * 1000).round, to: ((to - started) * 1000).round, bookings: results, slow: waits.count { _1 >= 1000 }, longest: waits.max,
    median: waits.sort[waits.size / 2], failed: results.count { _1.size > 2 }}, value]
end

# pt-online-schema-change を、MySQLと同じネットワークで実行する。--no-version-check は外部への問い合わせを止める。
File.write(File.join(ENV.fetch("LAB_WORK"), "my.cnf"), "[client]\nuser=root\npassword=#{ENV.fetch("LAB_PASSWORD")}\nhost=127.0.0.1\n")
File.write(File.join(ENV.fetch("LAB_WORK"), "app.cnf"), "[client]\nuser=events\npassword=#{ENV.fetch("LAB_PASSWORD")}\nhost=127.0.0.1\n")
File.chmod(0o755, ENV.fetch("LAB_WORK"))
def change(table, alter, *options, file: "my.cnf")
  started = now
  lines = []
  command = ["docker", "run", "--rm", "--label", "rails-lab=dev", "--network", "container:#{ENV.fetch("MYSQL_CONTAINER")}", "-v", "#{ENV.fetch("LAB_WORK")}:/etc/pt:ro",
             "percona/percona-toolkit:3.7.2", "pt-online-schema-change", "--alter", alter, "--no-version-check", "--no-buffer-stdout", *options, "F=/etc/pt/#{file},D=rails_lab_recording,t=#{table}"]
  status = Open3.popen2e(*command) do |input, out, thread|
    input.close
    out.each_line(chomp: true) { |line| lines << [((now - started) * 1000).round, line.force_encoding("UTF-8")] unless line.empty? }
    thread.value
  end
  {status: status.exitstatus, lines: lines.map { |at, line| [at, line.gsub("rails_lab_recording", "events_production").gsub(/`?\b[0-9a-f]{12}\b`?/, "db01").sub(/\A\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d /, "")] }}
end
def table(name) = DB.select_one("SHOW CREATE TABLE #{name}")["Create Table"]
def foreign_keys(name) = table(name).scan(/CONSTRAINT `(\S+)` FOREIGN KEY \(`(\w+)`\) REFERENCES `(\w+)`/)
def dumped(name)
  io = StringIO.new
  ActiveRecord::SchemaDumper.dump(ActiveRecord::Base.connection_pool, io)
  io.string.lines(chomp: true).grep(/add_foreign_key "#{name}"/).map(&:strip)
end

data = {mysql: DB.select_value("SELECT VERSION()"), changes: CHANGES, every_ms: (EVERY * 1000).round}
data[:direct], = while_booking { DB.execute("ALTER TABLE booking_changes MODIFY reason TEXT") }
DB.execute("ALTER TABLE booking_changes MODIFY reason VARCHAR(255)")
DB.execute("ANALYZE TABLE booking_changes")
data[:keys_before] = foreign_keys("booking_changes")
data[:schema_before] = dumped("booking_changes")

data[:dry_run] = change("booking_changes", "MODIFY reason TEXT", "--dry-run", "--print")
watch = true
seen = []
watcher = Thread.new do
  db = connect
  while watch
    tables = db.query("SHOW TABLES LIKE '%booking_changes%'").map { |r| r.values.first }.sort
    triggers = db.query("SELECT EVENT_MANIPULATION AS e, ACTION_STATEMENT AS s FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_TABLE = 'booking_changes'").map { |r| [r["e"], r["s"]] }.sort
    state = {tables:, triggers:}
    seen << state unless seen.last == state
    sleep 0.05
  end
end
data[:tool], log = while_booking { change("booking_changes", "MODIFY reason TEXT", "--execute") }
watch = false
watcher.join
data[:tool][:log] = log
data[:seen] = seen
data[:keys_after] = foreign_keys("booking_changes")
data[:schema_after] = dumped("booking_changes")
data[:counts] = {changes: DB.select_value("SELECT COUNT(*) FROM booking_changes"), without: DB.select_value("SELECT COUNT(*) FROM reservations r LEFT JOIN booking_changes c ON c.reservation_id = r.id WHERE c.id IS NULL")}
ChangeReasonToTextInBookingChanges.migrate(:up) # すでにTEXTなので、何も変更せずに終わる。
abort "型が違います" unless ActiveRecord::Base.connection.column_exists?(:booking_changes, :reason, :text)
begin
  DB.execute("ALTER TABLE booking_changes MODIFY reason VARCHAR(255)")
  ActiveRecord::Base.connection.schema_cache.clear!
  ChangeReasonToTextInBookingChanges.migrate(:up)
rescue StandardError => e
  data[:migration_error] = e.message.lines.map(&:strip).reject(&:empty?).last(2)
end

# ほかのテーブルから参照されているテーブルと、権限の足りないユーザー
data[:referenced] = change("reservations", "MODIFY name TEXT NOT NULL", "--execute")
DB.execute("CREATE USER events@'%' IDENTIFIED BY '#{ENV.fetch("LAB_PASSWORD")}'")
DB.execute("GRANT ALL ON rails_lab_recording.* TO events@'%'")
DB.execute("GRANT PROCESS, REPLICATION SLAVE ON *.* TO events@'%'")
# TLSで1回接続しておくと、TLSを使わない pt-online-schema-change もこのユーザーで接続できる。
Mysql2::Client.new(CONFIG.except(:adapter).merge(username: "events", ssl_mode: :required)).close
data[:no_privilege] = change("booking_changes", "MODIFY reason TEXT", "--execute", file: "app.cnf")

# 第81章のFULLTEXTインデックスを events に追加する。
data[:words], log = while_booking { change("events", "ADD FULLTEXT INDEX by_words (title, description) WITH PARSER ngram", "--execute", "--alter-foreign-keys-method", "auto") }
data[:words][:log] = log
data[:words][:found] = DB.select_value("SELECT COUNT(*) FROM events WHERE MATCH(title, description) AGAINST('\"天体\"' IN BOOLEAN MODE)")
data[:words][:keys] = foreign_keys("reservations")
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
