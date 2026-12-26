# frozen_string_literal: true

require "mysql2"
require_relative "../rollout/servers"

revisions = Lab.repository(%w[base v6 v7 v8 v9])
NAMES = revisions.invert.freeze
redis = Lab.redis
apps = {"app01" => 1, "app02" => 2, "app03" => 3}.map { |name, n| Lab::Server.new(name, n) }
app01, app02, = apps
job01 = Lab::Server.new("job01", 9)
all = [*apps, job01]
# 状態を調べる接続と、長いトランザクションを開いておく接続。
root, holder = Array.new(2) do
  Mysql2::Client.new(host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")), username: "root",
                     password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording")
end
BEFORE = {"v6" => "20270705100000", "v7" => "20270706100000"}.freeze
ROLL = File.read("#{__dir__}/roll.rb")
APP03 = %(server "app03", user: "deploy", roles: %w[app web]\n)
CSS = %w[v7 v8].to_h { |v| [File.read("#{Lab::HERE}/versions/#{v}/app/assets/stylesheets/events.css"), v] }.freeze

cap = lambda do |task, version = nil|
  out, code = Lab.cap(task, extra: APP03, **(version ? {BRANCH: version} : {})) do |config|
    config.sub(/^#region restart.*^#region sidekiq/m, "#region sidekiq").sub(/^#region hooks.*/m, "") +
      "set :puma_checks, 8\nset :log_level, :debug\n#{ROLL}"
  end
  {exit: code, tasks: Lab.read_log(out).map { |t| t[:task] }, out:}
end

# v6とv7をデプロイした後の状態を作る。
all.each do |server|
  server.sh(<<~SH)
    set -e
    cd /srv/events && mkdir -p releases shared/log shared/public/assets shared/tmp/pids shared/config
    echo 'style: light' > shared/config/map.yml
    for pair in v6:#{BEFORE['v6']} v7:#{BEFORE['v7']}; do
      to=releases/${pair#*:}
      git clone -q -b ${pair%:*} git@git.example.com:events.git $to 2>/dev/null
      (cd $to && git rev-parse HEAD > REVISION && rm -rf .git log public/assets tmp && mkdir -p public tmp &&
        ln -s /srv/events/shared/log log && ln -s /srv/events/shared/tmp/pids tmp/pids &&
        ln -s /srv/events/shared/public/assets public/assets)
    done
    ln -sfn /srv/events/releases/#{BEFORE['v7']} current
  SH
end
app01.sh("cd /srv/events/current && bin/rails db:migrate")
root.query("ALTER TABLE events ADD starts_at DATETIME(6)")
root.query("INSERT INTO events (id, name, starts_at) VALUES (7, '天体観測会', '2027-08-21 10:00:00')")

columns = lambda do |table|
  root.query("SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '#{table}'").map { |r| r["name"] }
end
version_of = ->(server, dir) { NAMES[server.sh("cat #{dir}/REVISION 2>/dev/null || true")] }
sidekiq_of = lambda do
  pid = job01.sh("pgrep -f '^sidekiq 7' || true").split.first
  pid && version_of.(job01, "/proc/#{pid}/cwd")
end
workers_of = lambda do |server|
  server.stats["worker_status"].map { |w| w["booted"] ? version_of.(server, "/proc/#{w['pid']}/cwd") : nil }
end
apply = ->(name) { app01.request(:post, "/events/7/reservations", body: {name:}).code.to_i }
retries = -> { redis.zrange("retry", 0, -1).map { |j| JSON.parse(j) } }

# 各サーバー、DB、ジョブ、送信済みのメールを調べる。
look = lambda do
  web = apps.to_h do |s|
    answers = Array.new(6) { NAMES[s.request(:get, "/events/7")["X-Events-Release"]] }.uniq.sort
    [s.name, {current: version_of.(s, "/srv/events/current"), running: workers_of.(s), answers:}]
  end
  css = app01.request(:get, "/events/7").body[%r{/assets/(events-\h+\.css)}, 1]
  {
    servers: web.merge("job01" => {current: version_of.(job01, "/srv/events/current"), running: [sidekiq_of.()]}),
    releases: app01.sh("cd /srv/events/releases && for r in $(ls -tr); do cat $r/REVISION; done").split.map { |sha| NAMES[sha] },
    css: CSS[File.read(app01.path("events/shared/public/assets/#{css}"))],
    columns: {entry_code: columns.("reservations").include?("entry_code"), place: columns.("events").include?("place")},
    rows: root.query("SELECT * FROM reservations ORDER BY id").map { |r| {name: r["name"], entry_code: r["entry_code"]} },
    jobs: retries.().map { |j| {name: j["wrapped"], error: j["error_class"], message: j["error_message"]} },
    queued: redis.llen("queue:mailers"),
    sent: redis.lrange("outbox", 0, -1)
  }
end

# v7だけが動いている状態に戻す。
reset = lambda do
  job01.stop_sidekiq if job01.sh("pgrep -c -f '^sidekiq 7' || true") != "0"
  apps.each { |s| s.stop_puma("KILL") if s.sh("pgrep -c -f '^puma' || true") != "0" }
  redis.flushdb
  root.query("DELETE FROM reservations")
  root.query("ALTER TABLE reservations DROP COLUMN entry_code") if columns.("reservations").include?("entry_code")
  root.query("ALTER TABLE events DROP COLUMN place") if columns.("events").include?("place")
  root.query("DELETE FROM schema_migrations WHERE version > '20261201000000'")
  all.each do |s|
    s.ungate("refuse")
    s.sh(<<~SH)
      cd /srv/events && ln -sfn /srv/events/releases/#{BEFORE['v7']} current
      ls -d releases/* | grep -v -e #{BEFORE['v6']} -e #{BEFORE['v7']} | xargs -r rm -rf
      rm -rf shared/public/assets/.manifest.json shared/public/assets/* *.tar.gz
      touch releases/#{BEFORE['v6']} && sleep 0.05 && touch releases/#{BEFORE['v7']}
    SH
  end
  apps.map { |s| Thread.new { s.sh("cd /srv/events/current && bin/rails assets:precompile"); s.puma } }.each(&:join)
  job01.sidekiq
  Lab.wait("Sidekiq") { sidekiq_of.() == "v7" }
  # 2つのワーカーに1回ずつ画面を返させ、マニフェストを読み込ませておく。
  apps.each { |s| 12.times { s.request(:get, "/events/7") } }
  apply.("伊藤")
end

# 失敗した後に、青木さんと森さんが申し込む。森さんの分だけ、メールの送信に失敗する。
book = lambda do
  apply.("青木")
  Lab.wait("青木さんのメール") { redis.llen("outbox") == 1 } if version_of.(app01, "/srv/events/current") != "v7"
  job01.gate("refuse")
  apply.("森")
  if redis.llen("outbox") == 1
    Lab.wait("森さんのジョブのリトライ待ち") { retries.().size == 1 }
    # 記録している間に実行されないように、リトライの予定時刻を遅らせる。
    redis.zadd("retry", Time.now.to_i + 3600, redis.zrange("retry", 0, 0).first)
  end
  job01.ungate("refuse")
end

# 対応した後に、チームが確認用の予約を1件追加し、残っていたリトライをすぐに実行させる。
settle = lambda do |want|
  Lab.wait("Sidekiqの再起動") { sidekiq_of.() == want }
  sent = redis.llen("outbox")
  apply.("確認用")
  Lab.wait("確認用のメール") { redis.llen("outbox") == sent + 1 } unless want == "v7"
  next if retries.().empty?
  count = retries.().first["retry_count"]
  redis.zadd("retry", 0, redis.zrange("retry", 0, 0).first)
  Lab.wait("リトライ", limit: 40) { retries.().empty? || retries.().first["retry_count"] != count }
end

POINTS = {
  # マイグレーションの途中で失敗する。長いトランザクションが events テーブルを使っている。
  "migrate" => {fault: -> { holder.query("BEGIN"); holder.query("SELECT COUNT(*) FROM events") }, fix: -> { holder.query("COMMIT") }, again: "v8"},
  # app02だけ、地図の設定ファイルがない。
  "switch" => {fault: -> { File.delete(app02.path("events/shared/config/map.yml")) },
               fix: -> { File.write(app02.path("events/shared/config/map.yml"), "style: light\n") }, again: "v8"},
  # デプロイは成功したが、メールに書かれた締め切りの日付が違う。
  "done" => {fault: -> {}, fix: -> {}, again: "v9"}
}.freeze

# 画面に表示された行から、止まったタスクと理由が分かるものを残す。途中のスタックトレースには、記録したマシンのパスが入る。
screen = lambda do |out|
  lines = out.gsub(%r{releases/\d{14}}, "releases/…").lines(chomp: true)
  shown = lines.drop(lines.index { |l| l.end_with?(" events:prepare") }).take_while { |l| !l.start_with?("#<Thread") }
  aborted = lines[lines.index("cap aborted!"), 2] + lines.grep(/\A(?:Tasks: TOP => events|\*\* )/)
  {lines: lines.size, times: lines.grep(/bin\/rails aborted!/).size, shown: shown.reject { |l| l.strip.empty? }, aborted:}
end

ARGV.each do |point|
  fault, fix, again = POINTS.fetch(point).values_at(:fault, :fix, :again)
  data = {point:}
  # 2回続けてロールバックするとv7のリリースも削除されるので、ロールバックを後に試す。
  %w[again rollback].each do |way|
    reset.()
    data[:before] ||= look.()
    fault.()
    deploy = cap.("deploy", "v8")
    abort deploy[:out] if deploy[:exit].zero? != (point == "done")
    Lab.wait("Sidekiqの再起動") { sidekiq_of.() == "v8" } unless point == "migrate"
    book.()
    data[:screen] ||= screen.(deploy[:out]) if point == "migrate"
    failed = {exit: deploy[:exit], tasks: deploy[:tasks], error: deploy[:out][/(?:Mysql2::Error[^\n]*|app02　Puma\S*)/], **look.()}
    data[:failed] ||= failed
    warn "失敗した直後の状態が、1回目と2回目で異なります" if data[:failed] != failed
    if way == "rollback"
      fix.() if point == "migrate"
      result = cap.("deploy:rollback")
      settle.("v7")
    else
      fix.()
      result = cap.("deploy", again)
      settle.(again)
    end
    abort result[:out] unless result[:exit].zero?
    data[way.to_sym] = {exit: result[:exit], tasks: result[:tasks], **look.()}
    if point == "done" && way == "rollback"
      twice = cap.("deploy:rollback")
      data[:twice] = {exit: twice[:exit], **look.().slice(:servers, :releases)}
    end
    fix.() if point == "switch"
  end
  if point == "switch"
    data[:puma_log] = File.readlines(app02.path("puma.log"), chomp: true).grep(/map\.yml/).first&.gsub(/\[\d+\] /, "")
  end
  data = data.slice(:point, :before, :failed, :rollback, :twice, :again, :puma_log, :screen)
  Lab.save("#{__dir__}/#{point}.json", data, revisions)
  Lab.lap(point)
end
