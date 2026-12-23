# frozen_string_literal: true

require "mysql2"
require_relative "../rollout/servers"

revisions = Lab.repository(%w[base v6 v7])
Lab.redis
apps = {"app01" => 1, "app02" => 2, "app03" => 3}.map { |name, n| Lab::Server.new(name, n) }
app01, app02, = apps
balancer = Lab::Server.new("lb01", 8)
data = {rolling: {}, css: {}, health: [], stop: []}
name = ->(value) { revisions.key(value) || value }
root = Mysql2::Client.new(host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")), username: "root", password: ENV.fetch("LAB_PASSWORD"))

# リリースを配置し、アセットをプリコンパイルする。Pumaはまだ停止しない。
NUMBERS = {"v6" => "20270705100000", "v7" => "20270706100000"}.freeze
place = lambda do |server, version|
  server.sh(<<~SH)
    set -e
    cd /srv/events && mkdir -p releases shared/log shared/public/assets shared/tmp/pids
    git clone -q -b #{version} git@git.example.com:events.git releases/#{NUMBERS[version]} 2>/dev/null
    cd releases/#{NUMBERS[version]} && git rev-parse HEAD > REVISION
    rm -rf log public/assets tmp && mkdir -p public tmp
    ln -s /srv/events/shared/log log; ln -s /srv/events/shared/tmp/pids tmp/pids
    ln -s /srv/events/shared/public/assets public/assets
    bin/rails assets:precompile
  SH
end
link = ->(server, version) { server.sh("ln -sfn /srv/events/releases/#{NUMBERS[version]} /srv/events/current") }

# 各サーバーのNginx。レスポンスヘッダーにサーバー名を付ける。
web = lambda do |server|
  <<~CONF
    server {
      listen 127.0.0.1:8080;
      add_header X-Served-By #{server.name} always;
      location /assets/ { root /srv/events/current/public; }
      location / { proxy_pass http://127.0.0.1:9292; }
    }
  CONF
end
# ロードバランサーの代わりのNginx。down を付けたサーバーには新しいリクエストを送らない。
POOL = File.read("#{__dir__}/pool.conf").sub(" down", "").freeze
pool = lambda do |out|
  apps.reduce(POOL) { |text, s| text.sub("#{s.name}:8080", "#{s.ip}:8080#{' down' if out.include?(s.name)}") }
end
out = []
move = ->(names) { out = names; balancer.reload_nginx(pool.(names)) }
code = lambda do |response|
  {server: response["X-Served-By"], version: name.(response["X-Events-Release"]), code: response.code.to_i}
end
ask = ->(times = 12) { Array.new(times) { code.(balancer.request(:get, "/events/7", port: 8080)) } }
count = ->(answers) { answers.group_by(&:itself).map { |k, v| k.merge(count: v.size) }.sort_by { |a| [a[:server], a[:code]] } }
# ロードバランサーを経由せず、1台ずつ確認する。
direct = lambda do |server|
  response = server.request(:get, "/ready")
  response.code == "200" ? name.(response["X-Events-Release"]) : nil
rescue SystemCallError
  nil
end
look = lambda do |at, server|
  {at:, server: server&.name, servers: apps.to_h { |s| [s.name, {pool: !out.include?(s.name), version: direct.(s)}] }, answers: count.(ask.())}
end

apps.each { |s| place.(s, "v6"); link.(s, "v6") }
app01.sh("cd /srv/events/current && bin/rails db:migrate && bin/rails runner 'Event.create!(id: 7, name: %q(天体観測会))'")
apps.map { |s| Thread.new { s.puma } }.each(&:join)
apps.each { |s| s.nginx(web.(s)) }
balancer.nginx(pool.([]))
Lab.lap("3台の準備")

# v7の画面に書かれたCSSを、続けて3回リクエストする。
css = lambda do
  page = app01.request(:get, "/events/7", port: 8080).body[%r{/assets/events-\h+\.css}]
  Array.new(3) { balancer.request(:get, page, port: 8080).code.to_i }
end

# ロードバランサーから外さずに停止する。アセットも、そのサーバーを更新するときに配置する。
move.([])
steps = [look.("before", nil)]
apps.each_with_index do |server, i|
  place.(server, "v7")
  link.(server, "v7")
  server.stop_puma
  steps << look.("stopped", server)
  server.puma
  steps << look.("started", server)
  move.([]) # 転送先の順番を最初のサーバーに戻す。
  data[:css][:each] = css.() if i.zero?
end
data[:rolling][:straight] = steps
Lab.lap("外さずに更新")

# v6に戻してから、1台ずつロードバランサーから外して更新する。
apps.each { |s| link.(s, "v6") }
apps.map { |s| Thread.new { s.stop_puma; s.puma } }.each(&:join)
move.([])
steps = [look.("before", nil)]
apps.each_with_index do |server, i|
  move.([server.name])
  steps << look.("out", server)
  link.(server, "v7")
  server.stop_puma
  steps << look.("stopped", server)
  server.puma
  steps << look.("started", server)
  move.([])
  steps << look.("in", server)
  data[:css][:ahead] = css.() if i.zero?
end
data[:rolling][:drained] = steps
Lab.lap("外して更新")

# app01の状態ごとに、ヘルスチェックのURLと募集ページが返すステータスコード。
check = lambda do |server|
  %w[/up /ready /events/7].to_h do |path|
    [path, server.request(:get, path, port: 8080, read: 2).code.to_i]
  rescue Net::ReadTimeout
    [path, nil]
  end
end
data[:health] << {state: "ok", servers: apps.to_h { |s| [s.name, check.(s)] }}
app01.stop_puma
data[:health] << {state: "stopped", servers: apps.to_h { |s| [s.name, check.(s)] }}
app01.gate("boot")
app01.start("bundle exec --gemfile=/srv/events/current/Gemfile puma -C /srv/events/current/config/puma.rb", "puma.log")
Lab.wait("起動の途中") { app01.reached?("boot") }
data[:health] << {state: "booting", servers: apps.to_h { |s| [s.name, check.(s)] }}
app01.ungate("boot")
Lab.wait("起動") { app01.stats&.fetch("booted_workers") == 2 }
root.query("SET GLOBAL offline_mode = ON")
data[:health] << {state: "db", servers: apps.to_h { |s| [s.name, check.(s)] }}
root.query("SET GLOBAL offline_mode = OFF")
Lab.wait("DBの復旧") { apps.all? { |s| check.(s).values == [200, 200, 200] } }
Lab.lap("ヘルスチェック")

# app01が森さんの申し込みを処理している間に、app01のPumaを停止する。
rows = -> { root.query("SELECT COUNT(*) AS n FROM rails_lab_recording.reservations WHERE name = '森'").first["n"] }
%w[drain term kill].each do |way|
  root.query("DELETE FROM rails_lab_recording.reservations")
  move.([])
  app01.gate("request")
  post = Thread.new { balancer.request(:post, "/events/7/reservations", port: 8080, body: {name: "森"}, read: 30).code.to_i }
  Lab.wait("申し込みの処理") { app01.reached?("request") }
  saved = rows.()
  move.(["app01"]) if way == "drain"
  app01.sh("pkill -#{way == 'kill' ? 'KILL' : 'TERM'} -f '^puma'") unless way == "drain"
  Lab.wait("受け付けの停止") { direct.(app01).nil? } unless way == "drain"
  during = count.(ask.(6))
  waiting = post.alive?
  app01.ungate("request")
  data[:stop] << {way:, saved:, waiting:, during:, code: post.value, rows: rows.()}
  way == "drain" ? app01.stop_puma : Lab.wait("Pumaの終了") { app01.sh("pgrep -c -f '^puma' || true") == "0" }
  app01.puma
end
Lab.save("#{__dir__}/records.json", data, revisions)
