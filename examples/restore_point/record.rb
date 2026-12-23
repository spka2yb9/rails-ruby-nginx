# frozen_string_literal: true

# db01 に予約を保存しながら、レプリカ db02 と復元先 restore01 の内容を記録する。
require_relative "../measure_app/app"
require_relative "repair"
require "active_support/testing/time_helpers"
require "json"
require "open3"
include ActiveSupport::Testing::TimeHelpers

SERVERS = {"db01" => ENV.fetch("DB01"), "db02" => ENV.fetch("DB02"), "restore01" => ENV.fetch("RESTORE01")}.freeze
# レプリケーションのユーザーに使えるパスワードは32文字まで
PASSWORD = ENV.fetch("LAB_PASSWORD")[0, 32]
def run(server, command, *options, input: "")
  out, error, status = Open3.capture3("docker", "exec", "-i", "-e", "MYSQL_PWD", SERVERS.fetch(server), command, "-uroot",
                                      "--default-character-set=utf8mb4", *options, stdin_data: input)
  [(out + error).force_encoding("UTF-8"), status.success?] # エラーは、いつも結果の後ろに付ける
end
def mysql(server, sql, *options)
  out, ok = run(server, "mysql", *options, input: sql)
  abort "#{server}　#{sql}\n#{out}" unless ok
  out
end
def rows(server, sql, *options)
  head, *lines = mysql(server, sql, *options).lines(chomp: true).map { |line| line.split("\t", -1) }
  lines.map { |line| head.zip(line.map { |v| v == "NULL" ? nil : v[/\A\d+\z/] ? v.to_i : v }).to_h }
end
def dump(server, *options)
  out, ok = run(server, "mysqldump", "--single-transaction", "--no-tablespaces", "--set-gtid-purged=OFF", *options)
  ok ? out : abort(out)
end
def wait(what)
  60.times { (value = yield) and return value; sleep 0.1 }
  abort "タイムアウトしました　#{what}"
end
def at(clock) = Time.zone.parse("2027-07-10 #{clock}")

@member = 1
def book(event_id, clock)
  member = Account.find(@member += 1)
  travel_to(at(clock)) { BookingIntake.call(event: Event.find(event_id), account: member, name: "参加者#{member.id}", source: "web") }
end
# 本人や担当者が、頼まれたとおりにキャンセルした予約番号
CANCELLED = []
def cancel(id, clock)
  CANCELLED << id
  travel_to(at(clock)) do
    Reservation.transaction do
      reservation = Reservation.lock.find(id)
      reservation.update!(status: "cancelled")
      reservation.changes_log.create!(actor: reservation.account, action: "cancelled")
    end
  end
end
# 流星群の観測会の予約と、ほかの2つのイベントの予約を数える。
COUNT = <<~SQL
  SELECT COALESCE(SUM(event_id = 12 AND status = 'confirmed'), 0) AS confirmed,
         COALESCE(SUM(event_id = 12 AND status = 'cancelled'), 0) AS cancelled,
         SUM(event_id <> 12 AND status = 'confirmed') AS others, MAX(id) AS last_id
  FROM reservations
SQL
def count(server, database = "events_production") = rows(server, COUNT, database).first
# レプリカが db01 の今の位置まで適用するのを待つ。
def catch_up
  now = rows("db01", "SHOW BINARY LOG STATUS").first
  mysql("db02", "SELECT SOURCE_POS_WAIT('#{now["File"]}', #{now["Position"]}, 20)")
end

EventsApp.initialize!
mysql("db01", <<~SQL)
  RESET BINARY LOGS AND GTIDS;
  SET GLOBAL binlog_rows_query_log_events = ON;
  CREATE DATABASE events_production;
  GRANT ALL ON events_production.* TO recorder@'%';
  CREATE USER repl@'%' IDENTIFIED BY '#{PASSWORD}';
  GRANT REPLICATION SLAVE ON *.* TO repl@'%';
  RESET BINARY LOGS AND GTIDS;
SQL
ActiveRecord::Base.establish_connection(ActiveRecord::Base.connection_db_config.configuration_hash.merge(database: "events_production"))
LabTables.create
LabTables.fill(members: 460)
{7 => "夜の天体観測会", 8 => "写真教室"}.each { |id, title| Event.create!(id:, organizer_id: 1, title:, capacity: 30, closes_at: at("18:00") + 41.days) }
ActiveRecord::Base.lease_connection.execute("ALTER TABLE reservations AUTO_INCREMENT = 4961")
data = {mysql: rows("db01", "SELECT VERSION() AS version").first["version"]}

# 午前3時のバックアップを取る。
40.times { |i| book(i.even? ? 7 : 8, "02:00") }
BACKUP = dump("db01", "--source-data=2", "events_production")
data[:source] = BACKUP[/^-- (CHANGE REPLICATION.+)/, 1]
file, start = data[:source].match(/SOURCE_LOG_FILE='(.+?)', SOURCE_LOG_POS=(\d+)/).captures
CONNECT = "CHANGE REPLICATION SOURCE TO SOURCE_HOST = 'db01', SOURCE_SSL = 1, SOURCE_LOG_FILE = '#{file}', SOURCE_LOG_POS = #{start}"
USER = "USER = 'repl' PASSWORD = '#{PASSWORD}'"
# バックアップを読み込み、db01のバイナリログを受け取れるようにする。
def load_backup(server)
  mysql(server, "STOP REPLICA; RESET REPLICA ALL; DROP DATABASE IF EXISTS events_production; CREATE DATABASE events_production")
  mysql(server, BACKUP, "events_production")
  mysql(server, CONNECT)
end
load_backup("db02")
mysql("db02", "START REPLICA #{USER}")

# 12時から14時20分まで。300件の予約の後、21人がキャンセルし、21人が新しく申し込んだ。
# 13時20分の1件だけは、電話で頼まれた担当者がSQLでキャンセルしたので、変更履歴がない。
300.times { book(12, "12:00") }
21.times do |i|
  time = "%02d:%02d" % (12 * 60 + 20 + i * 5).divmod(60)
  id = 5011 + 13 * i
  if time == "13:20"
    Reservation.find(id).update!(status: "cancelled")
    CANCELLED << id
  else
    cancel(id, time)
  end
  book(12, time)
end
catch_up
data[:replica] = {before: {db01: count("db01"), db02: count("db02")}}

# 14時20分の誤ったSQL
data[:wrong] = run("db01", "mysql", "-vvv", "--force", "--unbuffered", "events_production", input: File.read("restore_point/wrong.sql"))
               .first.gsub(/\(\d\.\d+ sec\)/, "(0.01 sec)").lines(chomp: true)
catch_up
data[:replica][:after] = {db01: count("db01"), db02: count("db02")}

# 14時20分から28分までに、50件の予約と2件のキャンセルを受け付けた。
50.times do |i|
  cancel(4987, "14:23") if i == 20
  ticket = book({9 => 7, 24 => 8, 39 => 8}.fetch(i, 12), "14:2#{i / 7}")
  cancel(5338, "14:25") if ticket.id == 5345
end
catch_up

# 誤ったSQLの位置を、バイナリログから探す。
events = rows("db01", "SHOW BINLOG EVENTS IN '#{file}' FROM #{start}")
wrong = events.index { |e| e["Event_type"] == "Rows_query" && e["Info"].include?("WHERE event_id = 12") && e["Info"].include?("cancelled") }
groups = events.slice_before { |e| e["Event_type"] == "Anonymous_Gtid" }.to_a
number = groups.index { |g| g.include?(events[wrong]) }
data[:events] = groups[number].map { |e| [e["Pos"], e["Event_type"], e["End_log_pos"], e["Info"][/\A# (.+)/, 1]] }
data[:near] = groups[number - 2..number + 2].map do |g|
  {from: g.first["Pos"], to: g.last["End_log_pos"], sql: g.filter_map { |e| e["Info"][/\A# (.+)/, 1] if e["Event_type"] == "Rows_query" }}
end

# バックアップを読み込み直しながら、適用する位置を変えて復元する。最後は誤ったSQLの直前にする。
data[:restore] = {}
{dump: nil, after: groups[number].last["End_log_pos"], latest: events.last["End_log_pos"], before: groups[number].first["Pos"]}.each do |name, position|
  load_backup("restore01")
  if position
    mysql("restore01", "START REPLICA UNTIL SOURCE_LOG_FILE = '#{file}', SOURCE_LOG_POS = #{position} #{USER}")
    status = wait("restore01") { s = mysql("restore01", "SHOW REPLICA STATUS\\G"); s if s.include?("Replica_SQL_Running: No") }
    data[:status] = status.lines.grep(/Exec_Source_Log_Pos|Replica_SQL_Running:|Last_SQL_Errno/).map(&:strip)
  end
  data[:restore][name] = {position: position || start.to_i, count: count("restore01")}
end

# 今の予約をレプリカから取り出し、restore01 の別のデータベースに入れて比べる。
mysql("restore01", "STOP REPLICA; CREATE DATABASE events_now")
mysql("restore01", dump("db02", "events_production", "reservations", "booking_changes"), "events_now")
data[:compare] = rows("restore01", File.read("restore_point/compare.sql"))
data[:deleted] = rows("restore01", <<~SQL).first["n"]
  SELECT COUNT(*) AS n FROM events_production.reservations r LEFT JOIN events_now.reservations n ON n.id = r.id WHERE n.id IS NULL
SQL
ids = rows("restore01", File.read("restore_point/targets.sql")).map { |r| r["id"] }
data[:targets] = {total: ids.size, first: ids.first, last: ids.last}

ways = {
  switch: "DELETE FROM events_try.reservations; INSERT INTO events_try.reservations SELECT * FROM events_production.reservations",
  all: "UPDATE events_try.reservations SET status = 'confirmed' WHERE event_id = 12 AND status = 'cancelled'",
  history: <<~SQL.chomp,
    UPDATE events_try.reservations t SET status = 'confirmed'
    WHERE event_id = 12 AND status = 'cancelled'
      AND NOT EXISTS (SELECT 1 FROM events_now.booking_changes h WHERE h.reservation_id = t.id AND h.action = 'cancelled')
  SQL
  different: <<~SQL.chomp,
    UPDATE events_try.reservations t JOIN events_production.reservations r ON r.id = t.id
    SET t.status = r.status WHERE t.status <> r.status
  SQL
  targets: "UPDATE events_try.reservations SET status = 'confirmed' WHERE id IN (#{ids.join(",")}) AND status = 'cancelled'"
}
data[:ways] = ways.transform_values do |sql|
  mysql("restore01", <<~SQL)
    DROP DATABASE IF EXISTS events_try; CREATE DATABASE events_try;
    CREATE TABLE events_try.reservations LIKE events_now.reservations;
    INSERT INTO events_try.reservations SELECT * FROM events_now.reservations;
    #{sql};
  SQL
  rows("restore01", <<~SQL).first
    SELECT (SELECT COUNT(*) FROM events_try.reservations WHERE id IN (#{ids.join(",")}) AND status = 'confirmed') AS back,
           (SELECT COUNT(*) FROM events_now.reservations n LEFT JOIN events_try.reservations t ON t.id = n.id WHERE t.id IS NULL) AS lost,
           (SELECT COUNT(*) FROM events_try.reservations WHERE id IN (#{CANCELLED.join(",")}) AND status = 'confirmed') AS revived,
           (SELECT COUNT(*) FROM events_try.reservations WHERE event_id = 12 AND status = 'confirmed') AS confirmed
  SQL
end

# 本番の予約を戻す。2回目は件数が合わないので、何も変更しない。
operator = Account.find(1)
data[:repair] = travel_to(at("15:31")) do
  Array.new(2) do
    Repair.call(ids:, expected: 300, operator:)
    "#{ids.size}件を予約中に戻しました"
  rescue RuntimeError => e
    e.message
  end
end
data[:repaired] = {db01: count("db01"), history: BookingChange.where(action: "corrected").count}
[5187, 5203].each { |id| cancel(id, "15:33") }
Event.find(12).update!(capacity: 350)
catch_up
data[:final] = {db01: count("db01"), db02: count("db02"), capacity: Event.find(12).capacity,
                twice: Reservation.confirmed.group(:event_id, :account_id).having("COUNT(*) > 1").count.size}

# db02 に切り替えた後の書き込み。app01 は db02 に接続し、app02 は接続先が db01 のまま残っている。
mysql("db02", "STOP REPLICA; RESET REPLICA ALL")
app02 = ActiveRecord::Base.connection_db_config.configuration_hash
app01 = app02.merge(port: ENV.fetch("DB02_PORT").to_i, username: "root")
data[:switch] = {}
ActiveRecord::Base.establish_connection(app01)
data[:switch][:db02] = book(12, "16:00").slice(:id, :name)
ActiveRecord::Base.establish_connection(app02)
mysql("db01", "SET GLOBAL super_read_only = ON")
begin
  book(12, "16:00")
  abort "読み取り専用の db01 に書き込めました"
rescue ActiveRecord::StatementInvalid => e
  data[:switch][:refused] = e.message
end
mysql("db01", "SET GLOBAL read_only = OFF") # super_read_only も同時にOFFになる
data[:switch][:db01] = book(12, "16:00").slice(:id, :name)
File.write("restore_point/records.json", JSON.pretty_generate(data) + "\n")
