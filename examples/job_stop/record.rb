# frozen_string_literal: true

require_relative "../rollout/servers"

revisions = Lab.repository(%w[v2 v3])
redis = Lab.redis
Lab::Server.new("app01", 1)
Lab::Server.new("app02", 2)
job01 = Lab::Server.new("job01", 9)
only_code = ->(s) { s.gsub(/^after "(deploy:published|puma:restart|puma:wait)".*\n/, "") }
%w[v2 v3].each do |version|
  out, code = Lab.cap("deploy", BRANCH: version) { |s| only_code.(s) }
  abort out unless code.zero?
end
releases = job01.sh("ls /srv/events/releases").split
job01.sh(<<~SH)
  cd /srv/events/current && bin/rails runner '
    event = Event.create!(id: 7, name: "天体観測会")
    %w[青木 伊藤 森].each { |name| event.reservations.create!(name:) }'
SH

# ジョブをエンキューするだけのRailsプロセスを1つ起動しておき、ジョブの名前を渡す。
File.mkfifo(job01.path("orders"))
job01.start("bash -c 'cd /srv/events/releases/#{releases.last} && bin/rails runner \"File.open(%q(/srv/orders), %q(r+)).each_line { |l| l.split.first.constantize.perform_later(l.split.last == %q(1) ? Reservation.first : Event.find(7)); STDOUT.puts :ok; STDOUT.flush }\"'", "orders.log")
orders = File.open(job01.path("orders"), "r+")
order = lambda do |line|
  before = File.exist?(job01.path("orders.log")) ? File.readlines(job01.path("orders.log")).size : 0
  orders.puts(line)
  orders.flush
  Lab.wait("ジョブのエンキュー") { File.exist?(job01.path("orders.log")) && File.readlines(job01.path("orders.log")).size > before }
end

link = ->(release) { job01.sh("ln -s /srv/events/releases/#{release} /srv/events/releases/current && mv /srv/events/releases/current /srv/events") }
version = ->(line) { revisions.reduce(line) { |text, (name, sha)| text.sub(sha, name) } }
sent = -> { redis.lrange("outbox", 0, -1).map(&version) }
queued = -> { redis.llen("queue:mailers") + redis.llen("queue:default") }
data = {jobs: []}

# way ごとに、1人目への送信が終わった後でシグナルを送る。
# timeout は5秒より短くしない。空いているスレッドが2秒間のBRPOPを終える前に停止し、戻したジョブを失うため。
{"term" => {timeout: 5}, "enough" => {}, "tstp" => {}, "kill" => {}, "split" => {timeout: 5, concurrency: 1}}.each do |way, options|
  redis.flushdb
  link.(releases.first)
  job01.gate("mail")
  job01.sidekiq(**options)
  order.(way == "split" ? "AnnounceAllJob 7" : "AnnounceJob 7")
  Lab.wait("ジョブの開始") { job01.reached?("mail") }
  job01.pass("mail")
  Lab.wait("1人目への送信") { sent.().size == 1 && job01.reached?("mail") }
  job01.sidekiq_log
  link.(releases.last)
  notes = [{at: "first", sent: sent.(), queued: queued.()}]

  if way == "tstp"
    job01.signal_sidekiq("TSTP")
    Lab.wait("TSTPの受信") { File.read(job01.path("sidekiq.log")).include?("no longer accepting") }
    order.("AnnounceOneJob 1")
    sleep 1
    notes << {at: "quiet", sent: sent.(), queued: queued.(), log: job01.sidekiq_log}
    2.times { |i| job01.pass("mail"); Lab.wait("残りの宛先への送信") { sent.().size == 2 + i } }
    Lab.wait("ジョブの完了") { File.read(job01.path("sidekiq.log")).scan(/INFO: done|: done/).any? && job01.sh("pgrep -a -f '^sidekiq 7'").include?("[0 of") }
    notes << {at: "finished", sent: sent.(), queued: queued.(), log: job01.sidekiq_log}
  end
  job01.signal_sidekiq(way == "kill" ? "KILL" : "TERM")
  if way == "enough"
    Lab.wait("TERMの受信") { File.read(job01.path("sidekiq.log")).include?("Pausing") }
    2.times { |i| job01.pass("mail"); Lab.wait("残りの宛先への送信") { sent.().size == 2 + i } }
  end
  Lab.wait("Sidekiqの再起動") { File.read(job01.path("sidekiq.log")).scan("Booted Rails").size == 2 }
  text = job01.sidekiq_log
  stop = text.index { |l| l.include?("Booted Rails") } || text.size
  sleep 1
  notes << {at: "stopped", sent: sent.(), queued: queued.(), busy: job01.reached?("mail") && way != "kill", log: text.first(stop)}
  if way == "kill"
    sleep 1
  else
    4.times { job01.pass("mail"); sleep 0.3 }
    Lab.wait("ジョブの再実行") { queued.().zero? && sent.().size >= 3 }
    sleep 0.5
  end
  notes << {at: "after", sent: sent.(), queued: queued.()}
  data[:jobs] << {way:, notes:}
  job01.stop_sidekiq
  job01.ungate("mail")
  File.write(job01.path("sidekiq.log"), "")
  job01.instance_variable_set(:@seen, 0)
  Lab.lap(way)
end

# v3にしかないジョブを、v2のSidekiqが取得した場合。
redis.flushdb
link.(releases.first)
job01.sidekiq
order.("SeatReportJob 7")
Lab.wait("リトライ待ち") { redis.zcard("retry") == 1 }
retried = JSON.parse(redis.zrange("retry", 0, 0).first)
data[:stranger] = {error: "#{retried['error_class']}　#{retried['error_message']}", retries: redis.zcard("retry"), sent: sent.()}
link.(releases.last)
job01.signal_sidekiq("TERM")
Lab.wait("Sidekiqの再起動") { File.read(job01.path("sidekiq.log")).scan("Booted Rails").size == 2 }
# 予定の時刻を待たずに、すぐにリトライさせる。
redis.zadd("retry", 0, redis.zrange("retry", 0, 0).first)
Lab.wait("リトライ") { redis.zcard("retry").zero? && sent.().any? }
data[:stranger][:after] = {retries: redis.zcard("retry"), sent: sent.()}
job01.stop_sidekiq

Lab.save("#{__dir__}/records.json", data, revisions)
