# frozen_string_literal: true

require_relative "../rollout/servers"

revisions = Lab.repository(%w[v2 v3])
Lab.redis
app01, app02, job01 = {"app01" => 1, "app02" => 2, "job01" => 9}.map { |name, n| Lab::Server.new(name, n) }
webs = [app01, app02]
quiet = ->(s) { s.gsub(/^after "(deploy:published|puma:restart|puma:wait)".*\n/, "") }
data = {}

out, code = Lab.cap("deploy", BRANCH: "v2", &quiet)
abort out unless code.zero?
app01.sh("cd /srv/events/current && bin/rails runner 'Event.create!(id: 7, name: %q(天体観測会))'")
webs.map { |s| Thread.new { s.puma } }.each(&:join)
job01.sidekiq

name = ->(value) { revisions.key(value) || value }
answers = ->(server) { 4.times.map { name.(server.request(:get, "/events/7")["X-Events-Release"]) }.uniq.sort }
look = lambda do |server|
  stats = server.stats
  {current: name.(server.sh("cat /srv/events/current/REVISION")), answers: answers.(server), phase: stats["phase"],
   booted: stats["booted_workers"], old: stats["old_workers"], workers: stats["worker_status"].map { |w| [w["phase"], w["booted"]] }}
end

data[:before] = {release: "releases/#{app01.current}"}

# 起動途中の状態を記録できるように、app01の新しいワーカーを待機させながらデプロイする。
app01.gate("boot")
steps = [{at: "before", **look.(app01)}]
deploy = Thread.new { Lab.cap("deploy", BRANCH: "v3") }
Lab.wait("1つ目のワーカー") { app01.reached?("boot") }
steps << {at: "first-stopped", **look.(app01)}
app01.pass("boot")
Lab.wait("2つ目のワーカー") { app01.reached?("boot") && app01.stats["worker_status"].any? { |w| w["phase"] == 1 && w["booted"] } }
steps << {at: "second-stopped", **look.(app01)}
app01.pass("boot")
Lab.wait("再起動の完了") { app01.stats["booted_workers"] == 2 }
app01.ungate("boot")
steps << {at: "done", **look.(app01)}
out, code = deploy.value
abort out unless code.zero?
data[:deploy] = Lab.read_log(out)
data[:steps] = steps
log = File.read(app01.path("puma.log")).lines(chomp: true).drop_while { |l| !l.include?("Starting phased") }
pids = log.join.scan(/\[(\d+)\]|(\d+)(?= for phased)/).flatten.compact.uniq
data[:puma_log] = log.reject { |l| l.include?("TERM sent") }.map do |l|
  l.gsub(/ in \d+\.\d+s/, "").gsub(/\b(#{pids.join('|')})\b/) { (4100 + pids.index($1)).to_s }
end

# 完了を待つタスクを外した場合と、新しいワーカーが起動しない場合。
app01.gate("boot")
out, code = Lab.cap("deploy", BRANCH: "v2") { |s| s.gsub(/^after "puma:.*\n/, "") }
Lab.wait("1つ目のワーカー") { app01.reached?("boot") }
data[:no_wait] = {exit: code, last: Lab.read_log(out).last(2).map { |t| t[:task] }, **look.(app01)}
app01.ungate("boot")
[app01, app02].each { |s| Lab.wait("再起動の完了") { s.stats["old_workers"].zero? && s.stats["booted_workers"] == 2 && answers.(s) == ["v2"] } }

app01.gate("boot")
out, code = Lab.cap("deploy", BRANCH: "v3") { |s| s + "\nset :puma_checks, 2\n" }
data[:timeout] = {exit: code, tasks: Lab.read_log(out).last(2).map { |t| t[:task] }, message: out[/app01　Puma[^\n(]*/].strip,
                  app01: look.(app01)}
app01.ungate("boot")

Lab.save("#{__dir__}/records.json", data, revisions)
