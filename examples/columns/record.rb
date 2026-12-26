# frozen_string_literal: true

require "open3"
require_relative "../member_setup"
require_relative "migrations"
require_relative "backfill"

ActiveRecord::Migration.verbose = false
# Rails 7.0以降のデフォルトの設定。INSERTには、起動時に読み込んだカラムをすべて並べる。
ActiveRecord::Base.partial_inserts = false
CONFIG = ActiveRecord::Base.connection_db_config.configuration_hash
def db = ActiveRecord::Base.lease_connection
def pool = ActiveRecord::Base.connection_pool
def check(what, ok) = ok || abort("想定と違います　#{what}")
def error_of(error) = "#{error.class}　#{error.message.sub(/\AMysql2::Error(?:::\w+)?: /, '').lines.first.strip.gsub(/Booted\d+::/, '')}"

# ロック待ちの原因を調べるユーザー。予約アプリのユーザーには、この権限を付けない。
class Watcher < ActiveRecord::Base
  self.abstract_class = true
  establish_connection(CONFIG.merge(username: "root"))
end
def watch = Watcher.lease_connection
def wait_for(what)
  80.times { found = yield and return found; sleep 0.05 }
  abort "#{what}を確認できませんでした"
end

# mysqlクライアントで実行したときの出力を、そのまま保存する。
def client(sql, database: "rails_lab_recording")
  out, status = Open3.capture2e({"MYSQL_PWD" => ENV.fetch("LAB_PASSWORD")}, "docker", "exec", "-e", "MYSQL_PWD", ENV.fetch("MYSQL_CONTAINER"),
                                "mysql", "-uroot", "--default-character-set=utf8mb4", "-t", database, "-e", sql)
  check(out, status.success?)
  out.chomp
end

STATES = {"note" => %w[note], "both" => %w[note loan_item], "item" => %w[loan_item], "must" => %w[note loan_item]}.freeze
def shape(state)
  db.execute("ALTER TABLE reservations #{%w[note loan_item].select { |c| db.column_exists?(:reservations, c) }.map { |c| "DROP COLUMN #{c}" }.join(', ')}") if db.columns(:reservations).any? { |c| %w[note loan_item].include?(c.name) }
  STATES.fetch(state).each do |c|
    type = c == "note" ? "VARCHAR(255)" : "VARCHAR(20)"
    db.execute("ALTER TABLE reservations ADD COLUMN #{c} #{type}#{' NOT NULL' if state == 'must' && c == 'loan_item'}")
  end
  Reservation.reset_column_information
end

# バージョンごとに接続を分け、起動時に読み込んだカラムの一覧を、それぞれがキャッシュし続けるようにする。
$booted = 0
def boot(version)
  source = File.read("#{__dir__}/versions/#{version[/v\d/]}.rb")
  source = source.sub(/^ *self\.ignored_columns.*\n/, "") if version.end_with?("plain")
  process = Object.const_set("Booted#{$booted += 1}", Module.new)
  process.module_eval("class Record < ActiveRecord::Base; self.abstract_class = true; end")
  process::Record.establish_connection(CONFIG)
  process.module_eval(source)
  process::Reservation.table_name = "reservations"
  process::Reservation.load_schema
  process::Reservation
end

def attempt
  sent = []
  seen = lambda do |*, payload|
    next if %w[SCHEMA TRANSACTION].include?(payload[:name]) || payload[:sql].match?(/\A(BEGIN|COMMIT|ROLLBACK|SET)/)
    values = payload[:binds].map { |b| b.respond_to?(:value_for_database) ? b.value_for_database : b }
    sent << payload[:sql].delete("`").gsub("?") { db.quote(values.shift) }
  end
  value = ActiveSupport::Notifications.subscribed(seen, "sql.active_record") { yield }
  {ok: true, sql: sent.first, value:}
rescue StandardError => e
  {ok: false, sql: sent.first, error: error_of(e)}
end

FORMS = {"borrow" => {note: "双眼鏡をお願いします", loan_item: "binoculars"}, "none" => {note: nil, loan_item: nil}}.freeze
def book(model, form)
  model.create!(event_id: 7, account_id: 1, name: "伊藤") { |r| r.apply(FORMS.fetch(form)) }
end

%w[ito aoki mori host].each.with_index(1) { |n, id| Account.create!(id:, email: "#{n}@example.test", password: SecureRandom.hex(20)) }
Event.create!(id: 7, capacity: 3, organizer_id: 4, closes_at: Time.utc(2027, 8, 20, 9))
Event.create!(id: 12, capacity: 300, organizer_id: 4, closes_at: Time.utc(2027, 8, 11, 9))
VERSIONS = %w[v3 v4 v5 v6 v6plain].freeze
data = {rails: Rails.version, mysql: db.select_value("SELECT VERSION()"), cells: [], reads: []}

# 1. バージョンとカラムの組み合わせ。v3は note だけのテーブル、ほかは両方のカラムがあるテーブルで起動し、動いている間にテーブルを変更する。
VERSIONS.product(STATES.keys) do |version, state|
  Reservation.delete_all
  shape("both")
  db.execute("INSERT INTO reservations (id, event_id, account_id, name, note, loan_item, status) VALUES (1, 7, 2, '青木 葵', '双眼鏡', 'binoculars', 'confirmed')")
  shape("note") if version == "v3"
  model = boot(version)
  shape(state) unless state == (version == "v3" ? "note" : "both")
  running = FORMS.keys.to_h { |form| [form, attempt { book(model, form).id && nil }] }.merge("read" => attempt { model.find(1).loan })
  running["read"].delete(:value)
  restarted = attempt { book(boot(version), "borrow").id && nil }
  data[:cells] << {version:, state:, running:, restarted:}
end

# 2. 両方のカラムがあるテーブルで、あるバージョンが保存した予約を、別のバージョンの名簿に表示する。
shape("both")
models = VERSIONS.first(4).to_h { |v| [v, boot(v)] }
models.each do |writer, model|
  id = book(model, "borrow").id
  data[:reads] << {writer:, shown: models.transform_values { |m| m.find(id).loan }}
end

# 3. 予約が2万件あるテーブルで、変更前の確認とバックフィルを試す。
ROWS = 20_000
shape("note")
Reservation.delete_all
notes = {"双眼鏡" => 6200, "双眼鏡をお願いします" => 1800, "双眼鏡は不要です" => 41, "車いすを使います" => 12}
values = notes.flat_map { |note, n| [note] * n }
values = Array.new(ROWS) { |i| [i + 1, 12, i % 3 + 1, "参加者#{i + 1}", nil, "confirmed"] }.each_with_index.map { |row, i| row.tap { row[4] = values[(i * 7919) % ROWS] } }
values.each_slice(2_000) do |rows|
  db.execute("INSERT INTO reservations (id, event_id, account_id, name, note, status) VALUES #{rows.map { |r| "(#{r.map { |v| db.quote(v) }.join(',')})" }.join(',')}")
end
db.execute("ANALYZE TABLE reservations")

old = pool.checkout
old.execute("BEGIN")
old.select_value("SELECT COUNT(*) FROM booking_changes")
data[:console] = [
  ["table", "SHOW CREATE TABLE reservations\\G"],
  ["note", "SELECT COUNT(*) AS bookings, note FROM reservations GROUP BY note ORDER BY bookings DESC;"],
  ["long", "SELECT trx_mysql_thread_id AS id, trx_state AS state, trx_query AS query FROM information_schema.innodb_trx;"],
  ["wait", "SELECT @@lock_wait_timeout, @@innodb_lock_wait_timeout;"]
].map { |key, cmd| {key:, cmd:, output: client(cmd).sub(/(\| +)\d+( \| RUNNING)/, '\141\2')} }
old.execute("COMMIT")
pool.checkin(old)

# ダンプから別のDBを作成し、行数とチェックサムを比較してから、そこでテーブルを変更してみる。
dump = <<~SH
  mysql -uroot -e 'CREATE DATABASE events_rehearsal'
  mysqldump -uroot --single-transaction rails_lab_recording | mysql -uroot events_rehearsal
SH
_, status = Open3.capture2e({"MYSQL_PWD" => ENV.fetch("LAB_PASSWORD")}, "docker", "exec", "-e", "MYSQL_PWD", ENV.fetch("MYSQL_CONTAINER"), "sh", "-c", dump)
check("復元", status.success?)
sums = %w[rails_lab_recording events_rehearsal].map do |name|
  [watch.select_value("SELECT COUNT(*) FROM #{name}.reservations"), watch.select_one("CHECKSUM TABLE #{name}.reservations")["Checksum"]]
end
data[:restore] = {rows: sums.map(&:first), same: sums.first == sums.last}

# 4. 変更の種類ごとに、指定したALGORITHMとLOCKで実行できるかを、復元したDBで試す。
watch.execute("USE events_rehearsal")
CHANGES = {
  "add" => "ADD COLUMN loan_item VARCHAR(20)",
  "drop" => "DROP COLUMN note",
  "index" => "ADD INDEX index_reservations_on_status (status)",
  "null" => "MODIFY name VARCHAR(255) NULL",
  "must" => "MODIFY note VARCHAR(255) NOT NULL",
  "longer" => "MODIFY note VARCHAR(500)",
  "type" => "MODIFY note TEXT",
  "check" => "ADD CONSTRAINT note_length CHECK (CHAR_LENGTH(note) < 200)",
  "foreign" => "ADD CONSTRAINT to_event FOREIGN KEY (event_id) REFERENCES events (id)"
}.freeze
trial = lambda do
  watch.execute("DROP TABLE IF EXISTS trial")
  watch.execute("CREATE TABLE trial LIKE reservations")
  watch.execute("INSERT INTO trial SELECT * FROM reservations LIMIT 100")
  # 1行だけNULLにする。NOT NULL に変更する前に、値を入れておく。
  watch.execute("UPDATE trial SET note = COALESCE(note, '')")
  watch.execute("UPDATE trial SET note = NULL LIMIT 1")
end
data[:ddl] = CHANGES.map do |key, change|
  tries = ["ALGORITHM=INSTANT", "ALGORITHM=INPLACE, LOCK=NONE", "ALGORITHM=COPY, LOCK=NONE", "ALGORITHM=COPY, LOCK=SHARED"].map do |how|
    trial.call
    watch.execute("UPDATE trial SET note = '' WHERE note IS NULL") if key == "must"
    watch.execute("ALTER TABLE trial #{change}, #{how}")
    {how:, ok: true}
  rescue ActiveRecord::StatementInvalid => e
    {how:, ok: false, error: error_of(e)}
  end
  {key:, change:, tries:}
end
trial.call
data[:left] = begin
  watch.execute("ALTER TABLE trial #{CHANGES["must"]}, ALGORITHM=INPLACE, LOCK=NONE")
rescue ActiveRecord::StatementInvalid => e
  error_of(e)
end
watch.execute("USE rails_lab_recording")

# 5. ALTER TABLE を待たせるトランザクションがある場合と、ない場合。
def waiting_sql
  watch.select_rows("SELECT state, LEFT(info, 60) FROM information_schema.processlist WHERE state LIKE 'Waiting for%' ORDER BY id")
end
def migrate(migration) = migration.new.migrate(:up)
def loan? = db.column_exists?(:reservations, :loan_item)
data[:locks] = {"free" => [false, nil], "wait" => [true, 60], "limit" => [true, 5]}.map do |way, (busy, limit)|
  shape("note")
  report = pool.checkout
  if busy
    report.execute("BEGIN")
    report.select_value("SELECT COUNT(*) FROM reservations")
  end
  source = AddLoanItemToReservations
  statements = []
  alter = Thread.new do
    error = nil
    listen = ->(*, payload) { statements << payload[:sql].squish if payload[:sql].match?(/\A\s*(SET|ALTER)/) }
    ActiveSupport::Notifications.subscribed(listen, "sql.active_record") do
      db.execute("SET SESSION lock_wait_timeout = 60")
      # 上限を設定しない場合を試すため、その行だけをスキップする。
      source = Class.new(AddLoanItemToReservations) { def execute(sql) = sql.include?("lock_wait_timeout") ? nil : super } unless limit == 5
      migrate(source)
    rescue ActiveRecord::ActiveRecordError => e
      error = error_of(e.cause.is_a?(ActiveRecord::ActiveRecordError) ? e.cause : e)
    end
    error
  ensure
    db.execute("SET SESSION lock_wait_timeout = 60")
    ActiveRecord::Base.connection_handler.clear_active_connections!
  end
  wait_for("ALTER TABLE の待機") { waiting_sql.any? { |_, sql| sql.to_s.include?("ALTER") } } if busy
  alter.join unless busy
  screens = ["SELECT COUNT(*) FROM reservations WHERE event_id = 7", "INSERT INTO reservations (event_id, account_id, name, status) VALUES (7, 3, '森', 'confirmed')"].map do |sql|
    Thread.new do
      db.execute(sql)
      :ok
    ensure
      ActiveRecord::Base.connection_handler.clear_active_connections!
    end
  end
  queued = busy ? wait_for("後から届いたSQLの待機") { waiting_sql.size == 3 && waiting_sql } : waiting_sql
  if way == "limit"
    alter.join
  elsif busy
    sleep 0.3
    check("待機の継続", screens.all?(&:alive?) && alter.alive?)
  end
  blocker = busy && way == "wait" ? watch.select_one("SELECT waiting_query, blocking_pid = #{report.select_value('SELECT CONNECTION_ID()')} AS found FROM sys.schema_table_lock_waits WHERE waiting_query LIKE 'ALTER%' AND blocking_lock_type = 'SHARED_READ' LIMIT 1") : nil
  before_end = screens.map { |t| t.join(2) ? "ok" : "waiting" }
  report.execute("COMMIT") if busy
  pool.checkin(report)
  screens.each(&:join)
  {way:, queued: queued.map(&:first), error: alter.value, before_end:, column: loan?, blocker:, statements: statements.reject { |s| s.include?("= 60") }}
end
db.execute("DELETE FROM reservations WHERE event_id = 7")

# 6. バックフィル。森さんは予約番号15000の名前を変更する。
target = 15_000
data[:backfill] = {rows: ROWS, notes: notes, ways: []}
rename = lambda do
  Thread.new do
    db.execute("UPDATE reservations SET name = '森 光' WHERE id = #{target}")
  ensure
    ActiveRecord::Base.connection_handler.clear_active_connections!
  end
end
locked = -> { watch.select_value("SELECT MAX(trx_rows_locked) FROM information_schema.innodb_trx").to_i.round(-2) }

shape("both")
Reservation.delete_all
values.each_slice(2_000) do |rows|
  db.execute("INSERT INTO reservations (id, event_id, account_id, name, note, status) VALUES #{rows.map { |r| "(#{r.map { |v| db.quote(v) }.join(',')})" }.join(',')}")
end
sql = []
listen = ->(*, payload) { sql << payload[:sql].delete("`") if payload[:sql].start_with?("UPDATE") }
once = {way: "once"}
Reservation.transaction do
  ActiveSupport::Notifications.subscribed(listen, "sql.active_record") { once[:changed] = LoanItemBackfill.all_at_once }
  once[:locked] = locked.()
  other = rename.()
  sleep 0.4
  once[:waited] = other.alive?
  $other = other
  raise ActiveRecord::Rollback
end
$other.join
data[:backfill][:ways] << once.merge(sql: sql.first)

# 1,000件ずつ更新する。3回目で中断してから、同じ処理をもう一度実行する。
steps = []
module LoanItemBackfill
  class << self
    attr_accessor :after_each
    def sleep(_) = after_each&.call
  end
end
batch = {way: "batches"}
largest = 0
quick = nil
LoanItemBackfill.after_each = lambda do
  steps << Reservation.where(loan_item: "binoculars").count
  if steps.size == 1
    t = rename.()
    quick = !!t.join(0.4)
  end
  raise "中断" if steps.size == 3
end
begin
  LoanItemBackfill.run
rescue RuntimeError
  batch[:stopped] = steps.dup
end
LoanItemBackfill.after_each = -> { steps << Reservation.where(loan_item: "binoculars").count }
LoanItemBackfill.run
batch[:steps] = steps
batch[:quick] = quick
batch[:left] = Reservation.where(loan_item: nil, note: LoanItemBackfill::WORDS).count
batch[:others] = Reservation.where(loan_item: nil).where.not(note: nil).group(:note).order(:note).count
LoanItemBackfill.after_each = nil
Reservation.update_all(loan_item: nil)
Reservation.transaction do
  Reservation.where(loan_item: nil, note: LoanItemBackfill::WORDS).in_batches(of: 1_000) do |group|
    sql.clear
    ActiveSupport::Notifications.subscribed(listen, "sql.active_record") { group.update_all(loan_item: "binoculars") }
    batch[:sql] = sql.first.sub(/IN \(\d+(?:, \d+)+\)/, "IN (…)")
    largest = locked.()
    raise ActiveRecord::Rollback
  end
end
batch[:locked] = largest
data[:backfill][:ways] << batch

# 行を読み込んだ後、書き込む前に、青木さんが貸し出しを取り消す。
person = Reservation.where(note: "双眼鏡").first
lost = {way: "read"}
Reservation.singleton_class.prepend(Module.new do
  def where(*args, **opts, &)
    super.tap do |rows|
      next unless opts.keys == [:id] && $stop_loan
      stop = $stop_loan
      $stop_loan = nil
      rows.define_singleton_method(:to_a) { super().tap { stop.call } }
    end
  end
end)
cancel = -> { Reservation.unscoped.where(id: person.id, status: "confirmed").update_all(note: nil, loan_item: nil) }
$stop_loan = cancel
LoanItemBackfill.read_then_write([person.id])
lost[:after] = Reservation.find_by(status: "confirmed", id: person.id).slice(:note, :loan_item)
person.update_columns(note: nil, loan_item: nil)
LoanItemBackfill.after_each = -> {}
LoanItemBackfill.run
lost[:by_sql] = Reservation.find_by(status: "confirmed", id: person.id).slice(:note, :loan_item)
data[:backfill][:ways] << lost

# 7. 2つの変更を1つのマイグレーションに書き、後の変更だけが失敗した場合。
shape("note")
first = begin
  migrate(AddLoanItemWithIndex)
rescue StandardError => e
  error_of(e)
end
data[:half] = {first:, column: loan?}
data[:half][:again] = begin
  migrate(AddLoanItemWithIndex)
rescue StandardError => e
  error_of(e)
end

text = JSON.pretty_generate(data)
abort "記録に残してはいけない値が含まれています" if text.include?(ENV.fetch("LAB_PASSWORD")) || text.include?(Dir.home)
File.write("#{__dir__}/records.json", text + "\n")
