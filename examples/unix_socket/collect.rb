# frozen_string_literal: true

errors = lambda do |file|
  File.readlines(file, chomp: true).grep(/\*\d+/).map { |l| l.sub(/\A\S+ \S+ (\[\w+\]) \d+#\d+: \*\d+ /, '\1 ').sub(/, client:.*/, "") }
end
cases = %w[ok stopped killed denied].map do |name|
  {name:, status: File.read("cases/#{name}.page").to_i, access: File.read("cases/#{name}.access").chomp,
   error: errors.("cases/#{name}.error").first, mode: File.read("cases/#{name}.mode").chomp, left: File.readlines("cases/#{name}.files", chomp: true),
   ss: File.read("cases/#{name}.ss").squeeze(" ").strip.sub(/ \d+ \* 0\z/, "")}
end
full = %w[6.6.1 7.2.0].product(%w[unix tcp]).map do |version, kind|
  pages = Dir["full.#{version}.#{kind}.[0-9]*"].map { |f| File.read(f).split }
  {puma: version, kind:, statuses: pages.map(&:first).tally, seconds: pages.map { |p| p.last.to_f.round(1) }.sort, errors: errors.("full.#{version}.#{kind}.error").tally}
end
queue = %w[6.6.1 7.2.0].map do |version|
  stats = JSON.parse(File.read("stats.#{version}"), symbolize_names: true)
  {puma: version, workers: stats[:worker_status].map { |w| w[:last_status].slice(:max_threads, :pool_capacity, :backlog, :busy_threads) }, ss: File.read("ss.#{version}")}
end
puts JSON.pretty_generate({nginx: "1.30.6", cases:, full:, queue:})
