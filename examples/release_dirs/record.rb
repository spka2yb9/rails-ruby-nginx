# frozen_string_literal: true

require_relative "../rollout/servers"

revisions = Lab.repository(%w[v2 v3])
Lab.redis
app01, app02, job01 = {"app01" => 1, "app02" => 2, "job01" => 9}.map { |name, n| Lab::Server.new(name, n) }
data = {assets: {}, places: [], cleanup: []}
name = ->(value) { revisions.key(value) || value }

hook = /^after "(deploy:published|puma:restart|puma:wait)".*\n/
only_puma = 'on roles(:web), in: :sequence do'
plain = ->(s) { s.gsub(hook, "") }
# テーブルは作成済みなので、2回目以降はマイグレーションを省略して時間を短縮する。
light = ->(s) { s.sub(/^ +on primary\(:db\) do\n.*\n +end\n/, "") }
separate = ->(s) { s.sub(', "public/assets"', "") }
# Pumaはapp01だけで動かすので、再起動の対象をapp01に限定する。
at = lambda do |place|
  ->(s) { plain.(s).gsub(only_puma, 'on "app01" do') + "\nafter \"#{place}\", \"puma:restart\"\n" }
end
deploy = lambda do |version, *edits|
  out, code = Lab.cap("deploy", BRANCH: version) { |s| edits.reduce(s) { |text, edit| edit.(text) } }
  code.zero? ? out : abort(out)
end
fresh = lambda do |server|
  Lab.wait("再起動の完了") { server.stats["old_workers"].zero? && server.stats["booted_workers"] == 2 }
end
restart = lambda do |server|
  phase = server.stats["phase"]
  server.sh("cd /srv/events/current && bundle exec pumactl -S /srv/events/shared/puma.state phased-restart")
  Lab.wait("再起動の開始") { server.stats["phase"] > phase }
  fresh.(server)
end

# 2つのワーカーの両方で、募集ページだけを開いておく。
warm = lambda do |server|
  Lab.wait("両方のワーカー") { server.request(:get, "/events/7"); server.stats["worker_status"].all? { |w| w["last_status"]["requests_count"].to_i.positive? } }
end

conf = <<~CONF
  #region server
  server {
    listen 127.0.0.1:8080;
    location /assets/ {
      root /srv/events/current/public;
    }
    location / {
      proxy_pass http://127.0.0.1:9292;
    }
  }
  #endregion
CONF

# 画面を開き、HTMLに書かれたCSSをリクエストする。old はデプロイ前に開いた画面のCSS。
old = nil
look = lambda do |moment|
  page = app01.request(:get, "/events/7", port: 8080)
  css = page.body[%r{/assets/events-\h+\.css}]
  old ||= css
  {moment:, current: name.(app01.sh("cat /srv/events/current/REVISION")), page: name.(page["X-Events-Release"]),
   css:, status: app01.request(:get, css, port: 8080).code.to_i, old_css: old,
   old_status: app01.request(:get, old, port: 8080).code.to_i}
end

{"separate" => [separate], "shared" => []}.each do |way, edits|
  Lab.servers.each { |s| s.sh("rm -rf /srv/events/*") } if way == "shared"
  deploy.("v2", plain, *edits)
  app01.sh("cd /srv/events/current && bin/rails runner 'Event.find_or_create_by!(id: 7, name: %q(天体観測会))'")
  app01.puma
  # ワーカーは最初に画面を返すときにマニフェストを読み込むので、両方のワーカーに1回ずつ返させておく。
  warm.(app01)
  app01.nginx(conf) if way == "separate"
  old = nil
  rows = [look.("before")]
  before = app01.current
  # current を切り替える前に再起動すると、Pumaは前のリリースをもう一度読み込む。
  place = way == "separate" ? "deploy:updated" : "deploy:published"
  if way == "separate"
    deploy.("v3", at.(place), light, *edits)
    Lab.wait("再起動の開始") { app01.stats["phase"] == 1 }
    fresh.(app01)
    dirs = app01.worker_dirs.uniq
    data[:places] << {place:, current: app01.current == before ? "old" : "new", workers: dirs == [before] ? "old" : "new"}
  else
    deploy.("v3", plain, light)
  end
  rows << look.("linked")
  restart.(app01)
  rows << look.("done")
  data[:assets][way] = rows
  app01.stop_puma if way == "separate"
end

# job01のSidekiqは2つ目のリリースで長いジョブを開始し、app02のPumaは3つ目のリリースで動かす。
job01.gate("mail")
job01.sidekiq
app01.sh(<<~SH)
  cd /srv/events/current && bin/rails runner '
    event = Event.find(7)
    event.reservations.create!(name: "青木")
    AnnounceJob.perform_later(event)'
SH
Lab.wait("ジョブの開始") { job01.reached?("mail") }
deploy.("v3", plain, light)
app02.puma
warm.(app02)

before = app01.current
phase = app01.stats["phase"]
deploy.("v3", at.("deploy:published"), light)
Lab.wait("再起動の開始") { app01.stats["phase"] > phase }
fresh.(app01)
data[:places] << {place: "deploy:published", current: app01.current == before ? "old" : "new", workers: app01.worker_dirs.uniq == [app01.current] ? "new" : "old"}

# リリースが4つある状態から、keep_releases を減らしながら古いリリースを削除する。
data[:releases] = app01.sh("ls /srv/events/releases").split.map { |r| "releases/#{r}" }
cwd = ->(server, title) { server.sh("readlink /proc/$(pgrep -o -f '^#{title}')/cwd").delete_prefix("/srv/events/") }
[4, 3, 2, 1].each do |keep|
  out, code = Lab.cap("deploy:cleanup") { |s| s + "\nset :keep_releases, #{keep}\n" }
  abort out unless code.zero?
  data[:cleanup] << {keep:, left: app02.sh("ls /srv/events/releases").split.map { |r| "releases/#{r}" },
                     log: Lab.read_log(out),
                     app01: cwd.(app01, "puma: cluster worker 0"), app02: cwd.(app02, "puma: cluster worker 0"), job01: cwd.(job01, "sidekiq 7")}
end
# 削除されたリリースで動いているapp02に、開いたことのある画面と、まだ開いていない画面をリクエストする。
data[:after] = %w[/events/7 /events/7/guide].map do |path|
  {path:, app02: 4.times.map { app02.request(:get, path).code.to_i }.uniq, app01: 4.times.map { app01.request(:get, path).code.to_i }.uniq}
end
data[:error] = File.read(app02.path("events/shared/log/production.log"))[/ActionController::\w+/]
job01.pass("mail")
Lab.save("#{__dir__}/records.json", data, revisions)
