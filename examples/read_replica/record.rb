# frozen_string_literal: true

# 申し込みはdb01、読み取りはdb02で処理し、反映が遅れたときに何が表示されるかを記録する。
# 引数なしで「GETはすべてレプリカ」、selector で「書き込みの後の2秒はプライマリ」の設定を調べる。
require_relative "setup"
ReplicaApp.initialize!
require_relative "app"

FILE = File.join(__dir__, "records.json")
data = SELECTOR ? JSON.parse(File.read(FILE), symbolize_names: true) : {mysql: row("DB01", "SELECT VERSION() AS v")["v"], rails: Rails.version, settings: {}}
unless SELECTOR
  connect_replica
  ActiveRecord::Schema.verbose = false
  ActiveRecord::Schema.define do
    create_table(:events) { |t| t.string :title, null: false; t.integer :views, null: false, default: 0 }
    create_table(:reservations) { |t| t.references :event, null: false, foreign_key: true; t.string :name, null: false; t.datetime :created_at, null: false }
  end
  Event.create!(id: 7, title: "夜の天体観測会")
  catch_up
end

def browser(name) = ActionDispatch::Integration::Session.new(Rails.application).tap { |s| s.define_singleton_method(:open) { |verb, path| process(verb, path, headers: {"X-Member" => name}); {status: response.status, **JSON.parse(response.body, symbolize_names: true)} } }
def seen(result) = {database: result[:database], shown: (result[:names] || abort("一覧を開けません　#{result}")).include?("伊藤")}
def replica = row("DB02", "SHOW REPLICA STATUS").slice("Replica_IO_Running", "Replica_SQL_Running", "Seconds_Behind_Source")

data[:settings][SELECTOR ? :selector : :replica] = %i[ready late].to_h do |state|
  ito, organizer = browser("伊藤"), browser("主催者")
  mysql("DB02", "STOP REPLICA SQL_THREAD") if state == :late
  created = ito.open(:post, "/reservations")
  catch_up if state == :ready # 追いついている状態を、毎回同じ結果で記録する。
  result = {created: created[:database], status: replica, own: seen(ito.open(:get, "/reservations")), roster: seen(organizer.open(:get, "/events/7/roster"))}
  sleep 2.1
  result[:later] = seen(ito.open(:get, "/reservations"))
  start_replica if state == :late
  catch_up
  result[:recovered] = seen(ito.open(:get, "/reservations"))
  Reservation.delete_all
  catch_up
  [state, result]
end

if SELECTOR
  someone = browser("森")
  data[:write_in_get] = someone.open(:get, "/events/7").slice(:status, :error, :message)
  someone.open(:post, "/reservations")
  data[:write_after_post] = someone.open(:get, "/events/7").slice(:status, :error, :message)
  catch_up
  data[:totals] = EventTotals.for(Date.current).then { |totals| totals == {7 => 1} } || abort("件数が違います")

  # 何もしていないときに、db01の追加がdb02で見えるまでの時間
  replica_db = Mysql2::Client.new(host: "127.0.0.1", port: ENV["DB02_PORT"].to_i, username: "root", password: ENV["LAB_PASSWORD"], database: "events_production")
  arrive = lambda do |limit|
    id = Reservation.create!(event_id: 7, name: "青木").id
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    behind = []
    until replica_db.query("SELECT id FROM reservations WHERE id = #{id}").any?
      elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started
      abort "反映されませんでした" if elapsed > limit
      behind << replica_db.query("SHOW REPLICA STATUS").first["Seconds_Behind_Source"].to_i
      sleep 0.001
    end
    [((Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000).round(1), behind.max]
  end
  quiet = Array.new(20) { arrive.(5).first }.sort
  data[:lag] = {quiet: {median: quiet[10], max: quiet.last}}

  # 20万行を1回で更新した直後と、1,000行ずつ更新した直後の予約
  db = ActiveRecord::Base.lease_connection
  db.execute("SET SESSION cte_max_recursion_depth = 200000")
  db.execute("CREATE TABLE search_logs (id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY, words VARCHAR(255) NOT NULL, hits INT NOT NULL)")
  db.execute("INSERT INTO search_logs (words, hits) WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 200000) SELECT CONCAT('検索語', i), i MOD 40 FROM n")
  catch_up
  updates = {
    once: -> { db.execute("UPDATE search_logs SET hits = hits + 1") },
    batches: -> { (0...200).each { |n| db.execute("UPDATE search_logs SET hits = hits + 1 WHERE id BETWEEN #{n * 1000 + 1} AND #{(n + 1) * 1000}") } }
  }
  data[:lag][:rows] = 200_000
  updates.each do |name, update|
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    update.call
    ms = ((Process.clock_gettime(Process::CLOCK_MONOTONIC) - started) * 1000).round
    arrived, behind = arrive.(60)
    data[:lag][name] = {ms:, arrived:, behind:}
    catch_up
  end

  # レプリカが停止したとき。エラーの文面にある接続先は、記録用のポートなので db02 に置き換える。
  someone = browser("伊藤")
  system("docker", "stop", "-t", "5", ENV.fetch("DB02"), out: File::NULL)
  refused = someone.open(:get, "/events/7/roster").slice(:status, :error, :message)
  data[:down] = {get: refused.merge(message: refused[:message].gsub(/127\.0\.0\.1(:\d+)?/, "db02")), post: someone.open(:post, "/reservations").slice(:status, :database),
                 own: someone.open(:get, "/reservations").slice(:status, :database)}
end
File.write(FILE, JSON.pretty_generate(data) + "\n")
