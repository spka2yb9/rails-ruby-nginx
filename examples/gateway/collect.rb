# frozen_string_literal: true

read = ->(file) { File.readlines(file, chomp: true).map { |l| t, name = l.split; [name, Float(t)] } }
buffers = %w[on off accel].map do |mode|
  marks = read.("buffer.#{mode}")
  zero = marks.assoc("start").last
  { mode:, **marks.to_h { |name, t| [name.to_sym, ((t - zero) * 1000).round] } }
end
tidy = lambda do |line|
  line.sub(%r{\A\d{4}/\d\d/\d\d [\d:]+ \[(\w+)\] \d+#\d+: \*\d+ }, '[\1] ')
      .sub(/, client: .*/, "").gsub(/\b\h{32}\b/, "6be2f04d").sub(/ for 127\.0\.0\.1 at .*/, "").sub(/ \((?:Views|ActiveRecord|GC).*/, "")
end
sizes = File.readlines("size.tsv", chomp: true).map do |l|
  limit, size, status, reached, error = l.split("\t", -1)
  { limit:, size: size.to_i, status: status.to_i, reached: reached == "1", error: tidy.(error.to_s) }
end
cases = %w[ok read closed app client refused connect].map do |name|
  marks = read.("#{name}/user") + (File.exist?("#{name}/app.events") ? read.("#{name}/app.events") : [])
  zero = marks.assoc("start").last
  marks[0][0] = "sent"
  marks << ["log", File.readlines("#{name}/clock.log").last.to_f]
  { name:, status: File.read("#{name}/code").to_i, saved: File.read("#{name}/saved").to_i,
    marks: marks.map { |n, t| { name: n, ms: ((t - zero) * 1000).round } }.sort_by { |m| m[:ms] },
    access: tidy.(File.readlines("#{name}/access.log", chomp: true).last),
    error: File.readlines("#{name}/error.log", chomp: true).grep(/\*\d+/).map(&tidy),
    rails: File.readlines("#{name}/rails.log", chomp: true).grep(/Started|Processing|Completed/).map(&tidy),
    puma: File.readlines("#{name}/puma", chomp: true).map { |l| l.sub(/\A\[\d+\] /, "").sub(/PID: \d+/, "PID: 4321") } }
end
puts JSON.pretty_generate({ ruby: RUBY_VERSION, rails: "8.1.2", puma: "7.2.0", nginx: "1.30.6", buffers:, guard: File.readlines("guard").map(&:to_i), sizes:, cases: })
