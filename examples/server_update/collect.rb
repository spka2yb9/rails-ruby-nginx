# frozen_string_literal: true

# 仮想マシンの中で取った記録から、教材で使う値だけを取り出して1つのJSONにまとめる。
# 使い方　ruby collect.rb <defaultの結果のディレクトリ> <keptの結果のディレクトリ>
require "json"

def state(dir, name, from)
  lines = File.readlines(File.join(dir, "#{name}.state"), chomp: true)
  take = ->(word) { lines.grep(/\A#{word} /).map { |l| l.delete_prefix("#{word} ") } }
  pid, started = take.("puma").first.split.map(&:to_i)
  {
    puma: {pid:, started: (started - from).round},
    packages: take.("package").to_h(&:split),
    files: take.("map"),
    kernel: take.("kernel").first,
    reboot: take.("reboot"),
    needrestart: lines.grep(/\ANEEDRESTART/)
  }
end

scenes = {default: ARGV[0], kept: ARGV[1]}.transform_values do |dir|
  from, to = %w[started finished].map { |name| File.read(File.join(dir, name)).to_f }
  requests = File.readlines(File.join(dir, "requests")).map(&:split).map { |a, b, status| [a.to_f - from, b.to_f - from, status] }.sort
  failed = requests.reject { |_, _, status| status == "200" }
  {
    seconds: (to - from).round,
    requests: requests.map(&:last).tally,
    failed: failed.empty? ? nil : {from: failed.first[0].round(1), to: failed.last[0].round(1)},
    slowest: requests.map { |a, b, _| b - a }.max.round(2),
    states: %w[before upgraded restarted rebooted].select { |n| File.exist?(File.join(dir, "#{n}.state")) }.to_h { |n| [n, state(dir, n, from)] }
  }
end
timer = File.read(File.join(ARGV[0], "timer"))[/^\[Timer\]\n(?:.+\n)+/].strip
puts JSON.pretty_generate({timer:, scenes:})
