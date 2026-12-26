# frozen_string_literal: true

# 仮想マシンの中で取った vmstat などの記録を、1つのJSONにまとめる。
require "json"
dir = ARGV[0]
read = ->(name) { File.readlines(File.join(dir, name), chomp: true) }
kernel, cpu = read.("server")
scenes = %w[idle disk limited busy steal].map do |name|
  vmstat = read.("#{name}.vmstat")
  # 1行目と2行目は見出し、3行目は起動してからの平均
  rows = vmstat.drop(3).map { |l| vmstat[1].split.zip(l.split.map(&:to_i)).to_h.slice("r", "b", "si", "so", "bi", "bo", "us", "sy", "id", "wa", "st") }
  count = File.join(dir, "#{name}.count")
  {name:, vmstat:, rows:, load: read.("#{name}.load").first.split.first(3).map(&:to_f), top: read.("#{name}.top"), processes: read.("#{name}.ps"), count: (File.read(count).to_f.round if File.exist?(count))}
end
puts JSON.pretty_generate({server: {kernel:, cpu: Integer(cpu)}, scenes:})
