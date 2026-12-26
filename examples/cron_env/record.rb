# frozen_string_literal: true

# 第59章。同じコマンドを、担当者のターミナルとcronで実行して比べる。cronは、サーバー役のコンテナの中で動かす。
require_relative "../reminders/boot"
require_relative "../reminders/server"

WAYS = File.expand_path("../reminders/ways", __dir__)
COMMANDS = {
  as_is: "bin/rails reminders:prepare",
  cd: "cd /srv/events/current && bin/rails reminders:prepare",
  path: "cd /srv/events/current && PATH=/opt/ruby/bin:$PATH bin/rails reminders:prepare",
  script: "/srv/events/current/bin/cron reminders:prepare"
}.freeze
data = {ruby: RUBY_VERSION, rails: Rails.version, cron: `dpkg-query -W -f '${Version}' cron`, commands: COMMANDS}

web01 = Server.new(network: ENV.fetch("MYSQL_CONTAINER"), now: "2027-08-20T19:00:00+09:00", env: Server::STAGING)
app02 = Server.new
at_exit { [web01, app02].each(&:close) }
web01.release("bin/cron", File.read("#{WAYS}/cron"))
web01.release("lib/tasks/reminders.rake", File.read("#{WAYS}/dated.rake"))

# bin/cron は出力をファイルに保存する。
result = ->(name, seen) { name == :script ? seen.merge(output: web01.root("cat /srv/events/shared/log/cron.log").strip) : seen }

# 担当者のターミナルの環境。
data[:shell] = %w[pwd PATH RAILS_ENV].zip(web01.terminal('pwd; echo "$PATH"; echo "$RAILS_ENV"')[:output].lines(chomp: true)).to_h
data[:env_file] = web01.root("stat -c '%U %G %a' /etc/events/staging.env").strip
reset
data[:terminal] = COMMANDS.map { |name, command| Thread.new { [name, web01.terminal(command)] } }.to_h(&:value)
data[:terminal][:script] = result.(:script, data[:terminal][:script])
check("ターミナルで保存した件数", OutboundMessage.count, 3)
web01.root(": > /srv/events/shared/log/cron.log")

# cronを待たずに、同じ条件で試すコマンド。
reset
rehearse = ->(command) { web01.terminal("env -i HOME=$HOME PATH=/usr/bin:/bin sh -c 'cd; #{command}'") }
data[:rehearsal] = COMMANDS.map { |name, command| Thread.new { [name, rehearse.(command)] } }.to_h(&:value)
data[:rehearsal][:script] = result.(:script, data[:rehearsal][:script])
web01.root(": > /srv/events/shared/log/cron.log")

# 次の分になるまで待ち、本物のcronに実行させる。cronを起動した分に予定があったコマンドは、実行されない。
reset
web01.root("rm -f /lab/syslog.old; : > /lab/syslog")
now = Time.now
web01.crontab([
  *COMMANDS.map { |name, command| "* * * * * (#{command}) > /lab/#{name}.log 2>&1; echo $? > /lab/#{name}.status" },
  "* * * * * #{COMMANDS[:as_is]}",
  "* * * * * env > /lab/environment",
  "#{now.min} #{now.hour} * * * echo missed > /lab/missed"
])
app02.crontab(["* * * * * echo run > /lab/environment"])
[web01, app02].each(&:start_cron)
web01.wait("cronの実行") { COMMANDS.keys.all? { web01.lab?("#{_1}.status") } && web01.lab?("environment") && app02.lab?("environment") }
data[:cron_runs] = COMMANDS.to_h { |name, _| [name, result.(name, {output: web01.read("#{name}.log"), status: web01.read("#{name}.status").to_i})] }
check("cronで保存した件数", OutboundMessage.count, 3)
data[:environment] = web01.read("environment").lines(chomp: true).sort
data[:missed] = web01.lab?("missed")
data[:both] = [web01, app02].all? { _1.lab?("environment") }
sleep 1
log = web01.read("syslog").lines(chomp: true)
data[:log] = [/CMD \(#{Regexp.escape(COMMANDS[:as_is])}\)/, /No MTA installed/].map do |line|
  "Aug 20 19:00:01 web01 " + log.grep(line).first[/CRON\[\d+\]: .*/].sub(/\[\d+\]/, "[4120]")
end

# 記録にはパスを残さない決まりなので、deploy のホームディレクトリは ~ と書く。
data = JSON.parse(JSON.generate(data).gsub("/home/deploy", "~"), symbolize_names: true)
puts JSON.pretty_generate(data)
check("終了ステータス", %i[terminal rehearsal cron_runs].map { |place| data[place].values.map { _1[:status] } },
      [[0, 0, 0, 0], [127, 127, 1, 0], [127, 127, 1, 0]])
plain = ->(runs) { runs.values.map { _1[:output].tr("‘’", "''").delete_prefix("/bin/") } }
check("cronと練習の出力", plain.(data[:cron_runs]), plain.(data[:rehearsal]))
save(__dir__, data)
