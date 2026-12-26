# frozen_string_literal: true

# 主催者の集計がコミットされないまま、マイグレーションと募集ページの表示が続けて届いた状態を作る。
# 待っているコネクションの調べ方と、マイグレーションを Ctrl+C で止めた場合、KILL で止めた場合を記録する。
require "active_record"
require "active_support/core_ext/string/filters"
require "json"
require "mysql2"
require "tmpdir"

OPTIONS = {host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"}.freeze
PAGE = "SELECT * FROM reservations WHERE event_id = 7"
BLOCKER = File.read("#{__dir__}/blocker.sql").delete_suffix(";\n")
# 教材の画面で使うコネクションID
SHOWN = {report: 41, change: 58, page: 63}.freeze
MIGRATION = <<~RUBY
  require "active_record"
  ActiveRecord::Base.establish_connection(adapter: "mysql2", username: "recorder", password: ENV["LAB_PASSWORD"], **#{OPTIONS.except(:password)})
  ActiveRecord::Migration.new.add_column(:reservations, :loan_item, :string, limit: 20)
RUBY

def connect(username = "recorder") = Mysql2::Client.new(username:, **OPTIONS)
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)
def wait_for(name, limit = 10)
  started = clock
  until (found = yield)
    raise "#{name}を確認できませんでした" if clock - started > limit
    sleep 0.05
  end
  found
end

ADMIN = connect("root")
def connections = ADMIN.query("SHOW FULL PROCESSLIST").select { |row| row["User"] == "recorder" }
def added? = ADMIN.query("SHOW COLUMNS FROM reservations LIKE 'loan_item'").any?

def try(way)
  output = "#{Dir.tmpdir}/stuck-ddl-#{Process.pid}.txt"
  # トランザクションの中で予約を数えた後、コミットしていないコネクション
  report = connect
  report.query("BEGIN")
  report.query("SELECT COUNT(*) FROM reservations")
  pid = spawn("ruby", "-e", MIGRATION, %i[out err] => output)
  altering = wait_for("ALTER TABLE の待機") { connections.find { |row| row["Info"].to_s.start_with?("ALTER TABLE") } }
  page = connect
  page.query(PAGE, async: true)
  wait_for("募集ページの待機") { connections.any? { |row| row["Id"] == page.thread_id && row["State"].include?("metadata lock") } }
  sleep 2
  ids = {report.thread_id => SHOWN[:report], altering["Id"] => SHOWN[:change], page.thread_id => SHOWN[:page]}
  rows = -> { connections.map { |row| {id: ids[row["Id"]], command: row["Command"], time: row["Time"], state: row["State"], info: row["Info"]&.squish} } }
  before = rows.call
  blocker = ADMIN.query(BLOCKER).map { |row| row.transform_values { |id| ids[id] } }
  row_locks = ADMIN.query("SELECT COUNT(*) AS n FROM sys.innodb_lock_waits").first["n"]

  at = clock
  case way
  when "interrupt" then Process.kill(:INT, pid)
  when "kill_change" then ADMIN.query("KILL #{altering["Id"]}")
  when "kill_report" then ADMIN.query("KILL #{report.thread_id}")
  end
  _, status = Process.wait2(pid)
  shown = IO.for_fd(page.socket, autoclose: false).wait_readable(3)
  seconds = (clock - at).round(1)
  after = rows.call
  # 止めた後に集計が終わると、ALTER TABLE が実行されるか
  report.query("COMMIT") unless way == "kill_report"
  sleep 1
  {way:, before:, blocker:, row_locks:, shown: !shown.nil?, seconds:, after:, exit: status.exitstatus || "SIG#{Signal.signame(status.termsig)}",
   error: File.read(output)[/ActiveRecord::\w+|Interrupt/], added: added?}
ensure
  [report, page].compact.each(&:close)
  wait_for("接続の終了") do
    connections.each { |row| ADMIN.query("KILL #{row["Id"]}") }.empty?
  rescue Mysql2::Error # 一覧を取得した後に終了したコネクション
    false
  end
  ADMIN.query("ALTER TABLE reservations DROP COLUMN loan_item") if added?
  File.delete(output) if File.exist?(output)
end

ADMIN.query("CREATE TABLE reservations (id BIGINT PRIMARY KEY AUTO_INCREMENT, event_id BIGINT NOT NULL, name VARCHAR(50) NOT NULL)")
ADMIN.query("INSERT INTO reservations (event_id, name) VALUES (7, '伊藤'), (7, '森')")
tries = %w[interrupt kill_change kill_report].map { try(it) }
puts JSON.pretty_generate({ruby: RUBY_VERSION, rails: ActiveRecord.version.to_s, mysql2: Mysql2::VERSION, mysql: ADMIN.query("SELECT VERSION() v").first["v"], tries:})
