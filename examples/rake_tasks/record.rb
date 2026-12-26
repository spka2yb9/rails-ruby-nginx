# frozen_string_literal: true

# 第59章。Rakeタスクのコードを4通りに変え、サーバー役のコンテナのターミナルで4つのコマンドを実行する。
require_relative "../reminders/boot"
require_relative "../reminders/server"

ways = ->(name) { File.read(File.expand_path("../reminders/ways/#{name}.rake", __dir__)) }
dated = ways.("dated")
TASKS = {
  written: dated,
  without_desc: dated.sub(/^  desc.*\n/, ""),
  without_environment: dated.sub("[:date] => :environment", "[:date]"),
  rescued: ways.("rescued")
}.freeze
COMMANDS = {
  list: "bin/rails -T reminders",
  plain: "bin/rails reminders:prepare",
  dated: 'bin/rails "reminders:prepare[2027-08-22]"',
  wrong: 'bin/rails "reminders:prepare[2027-08-32]"'
}.freeze

# 2台に分けて、同時に実行する。
servers = Array.new(2) do
  Server.new(network: ENV.fetch("MYSQL_CONTAINER"), now: "2027-08-20T19:00:00+09:00", env: Server::STAGING)
end
at_exit { servers.each(&:close) }
reset
run = lambda do |server, code|
  server.release("lib/tasks/reminders.rake", code)
  COMMANDS.map { |name, command| Thread.new { [name, {command:, **server.terminal(command)}] } }.to_h(&:value)
end
seen = TASKS.to_a.each_slice(2).to_a.transpose.zip(servers).map do |tasks, server|
  Thread.new { tasks.map { |name, code| [name, {code: code.lines.grep_v(/region task|endregion/).join.rstrip, runs: run.(server, code)}] } }
end
tasks = seen.flat_map(&:value).to_h.slice(*TASKS.keys)
first = run.(servers.first, ways.("first"))
data = {ruby: RUBY_VERSION, rails: Rails.version, tasks:, first: first.slice(:list, :plain)}
puts JSON.pretty_generate(data)
check("終了ステータス", tasks.transform_values { |t| t[:runs].values.map { _1[:status] } },
      {written: [0, 0, 0, 1], without_desc: [0, 0, 0, 1], without_environment: [0, 1, 1, 1], rescued: [0, 0, 0, 0]})
check("最初のタスク", first[:plain], tasks[:written][:runs][:plain])
save(__dir__, data)
