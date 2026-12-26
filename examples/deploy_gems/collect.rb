# frozen_string_literal: true

# 仮想マシンから取り出したログを、教材で使う形にまとめる。使い方　ruby collect.rb <outのディレクトリ>
# puma:restart か puma:reload が始まった時刻を0秒にする。コミットハッシュはバージョンの名前に、マシンのパスは消す。
require "json"

OUT = ARGV.fetch(0)
NAMES = File.readlines(File.join(OUT, "revisions")).to_h { it.split }
def read(name) = File.exist?(File.join(OUT, name)) ? File.read(File.join(OUT, name)) : ""
def named(text) = NAMES.reduce(text) { |t, (sha, name)| t.gsub(sha, name) }

# 1つのデプロイの、タスクの始まりと長さ、終了コード、失敗したコマンドのメッセージ。
def deploy(name)
  lines = named(read("#{name}.cap")).lines(chomp: true).filter_map { |l| l.match(/\A([\d.]+) (.*)\z/)&.then { [it[1].to_f, it[2]] } }
  tasks = lines.filter_map { |at, text| [at, $1] if text =~ /\A\d\d:\d\d ([a-z_]+(?::[a-z_]+)+)\z/ }
  zero = tasks.find { |_, task| task.match?(/\Apuma:(restart|reload)\z/) }&.first or return
  finish = lines.last.first
  # 待つタスクの見出しは、待ち終わってから表示される。再起動のコマンドが終わった時刻を、待ち始めた時刻にする。
  if name.include?("wait")
    from = lines.reverse.find { |at, text| text.include?("✔") && at < (tasks[tasks.index { it[1] == "puma:reload" } + 1]&.first || finish) }.first
    tasks = tasks.reject { it[1] == "puma:wait" }.push([from, "puma:wait"]).sort_by(&:first)
  end
  rows = tasks.each_with_index.map { |(at, task), i| {task:, at: (at - zero).round(2), seconds: ((tasks[i + 1]&.first || finish) - at).round(2)} }
  said = lines.map(&:last).grep(/\A(?:SSHKit::Command::Failed|RuntimeError|The deploy has failed)/).map { it.sub(/ \(.*\)\z/, "") }.uniq
  said = lines.map(&:last).grep(/stderr: \S/).map { it.sub(/\A.*stderr: /, "") }.uniq if said.empty?
  {zero:, exit: lines.last.last[/exit (\d+)/, 1].to_i, finish: (finish - zero).round(2), tasks: rows, said: said.first(3)}
end

# 続けて同じ結果になったリクエストを1つの区間にまとめる。wait は、レスポンスが届くまでの最長の秒数。2秒以上待った区間には、最初のレスポンスが届いた時刻 answered も付ける。
def requests(name, zero)
  rows = named(read("#{name}.requests")).lines.map(&:split).map { |from, to, status, version| [from.to_f - zero, to.to_f - zero, status, version] }.sort_by(&:first)
  rows.each { |r| r << (r[1] - r[0] >= 2) }
  rows.chunk_while { |a, b| a[2..] == b[2..] }.map do |list|
    {from: list.first[0].round(1), to: list.last[0].round(1), status: list.first[2], version: list.first[3], count: list.size, wait: list.map { |r| r[1] - r[0] }.max.round(1),
     answered: (list.map { |r| r[1] }.min.round(1) if list.first[4])}.compact
  end
end

def state(name)
  text = named(read("#{name}.state"))
  puma, sidekiq = text.scan(/^ActiveState=(\S+)$/).flatten
  {puma:, sidekiq:, current: text[/^current=(\S+)/, 1], workers: text.scan(/puma: cluster worker \d+: \d+/).size, restarts: text.scan(/^NRestarts=(\d+)/).flatten.map(&:to_i)}
end

scenes = %w[restart restart_broken rollback phased_preload phased phased_wait phased_broken phased_wait_broken nodir socket socket_broken].to_h do |name|
  run = deploy(name) or next [name, nil]
  zero = run.delete(:zero)
  [name, {**run, requests: requests(name, zero), now: state("#{name}.now"), later: state("#{name}.later")}]
end.compact

unit = ->(name) { read(name).lines.reject { it.start_with?("#") }.join.strip }
data = {
  versions: read("versions").lines(chomp: true), scenes:, reloads: JSON.parse(read("reloads")),
  units: {puma: unit["puma.service"], sidekiq: unit["sidekiq.service"], socket: unit["puma.socket"]},
  dry_run: read("dry_run_rails").lines(chomp: true).filter_map { it[/\A\s*\d\d:\d\d ([a-z_]+(?::[a-z_]+)+)\z/, 1] || it[/\*\* Execute ([a-z_:]+)/, 1] },
  status: {system: read("status_system").lines(chomp: true).first(2), user: read("status_user").lines(chomp: true).first(4)},
  preload_log: read("preload_log").lines.first.to_s.strip, logs: read("logs").lines.filter_map { it[/\S+\.log$/] }, linger: read("linger").lines.map(&:strip)
}
text = JSON.pretty_generate(data)
abort "マシンのパスが残っています　#{text[%r{\S*(/tmp/claude|/home/i_)\S*}]}" if text.match?(%r{/tmp/claude|/home/i_})
puts text
