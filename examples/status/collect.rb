# frozen_string_literal: true

require "etc"

# 実行したマシンのユーザー名、日付、PIDを教材用の値に置き換え、トークンを非表示にする。
numbers = {}
short = ->(n) { numbers[n] ||= (2101 + numbers.size).to_s }
clean = lambda do |text|
  text.lines.map do |line|
    if (m = line.match(/\Aroot +(\d+) +(\d+) (puma.*)/))
      parent = m[2] == "1" ? "1" : short.(m[2])
      line = format("deploy   %s %5s %s\n", short.(m[1]), parent, m[3].gsub(/(?<=: )\d+(?= \[)/, &short))
    end
    line.gsub(/\broot root\b/, "deploy deploy").gsub(/[A-Z][a-z]{2} [ \d]\d \d\d:\d\d/, "Jul  1 09:00")
      .gsub(/20\d\d-\d\d-\d\dT\d\d:(\d\d:\d\dZ)/, '2027-07-01T00:\1')
      .gsub(/(?<=\A\[)\d+(?=\])|(?<=PID: )\d+|(?<=\Apid: )\d+|(?<="pid":)\d+/, &short)
      .gsub(/(?<=control_auth_token: )\h+/, "（非表示）")
  end.join.chomp
end
outputs = lambda do |dir|
  numbers.clear
  # PIDは、マスタープロセス、ワーカー0、ワーカー1の順に付ける。
  File.read("#{dir}/out.ps").scan(/^root +(\d+)/) { |(pid)| short.(pid) } if File.exist?("#{dir}/out.ps")
  Dir["#{dir}/out.*"].sort.to_h do |file|
    cmd, out = File.read(file).split("\n", 2)
    [File.basename(file).delete_prefix("out."), { cmd:, output: clean.(out) }]
  end
end
group = ->(name) { Dir["#{name}.*"].sort.to_h { |dir| [dir.delete_prefix("#{name}."), outputs.(dir)] } }
loads = [4, 10, 14].to_h do |count|
  read = lambda do |file|
    JSON.parse(File.read("load.#{count}/#{file}.json"), symbolize_names: true)[:worker_status].map { |w| w[:last_status].slice(:busy_threads, :backlog, :pool_capacity, :running, :max_threads) }
  end
  [count, { soon: read.("soon"), later: read.("later") }]
end
puts JSON.pretty_generate({ ruby: RUBY_VERSION, puma: "7.2.0", permission: group.("permission"), control: group.("control"), loads:, cases: group.("case") })
