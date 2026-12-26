# frozen_string_literal: true

read = ->(name) { JSON.parse(File.read(name), symbolize_names: true) }
reuse = %w[5s 75s].map do |timeout|
  log = File.readlines("access.#{timeout}", chomp: true).map(&:split)
  {timeout:, **read.("reuse.#{timeout}"), log: log.map { |connection, nth, method, uri, status| {after: uri[/after=(\w+)/, 1], connection: Integer(connection), nth: Integer(nth), method:, status: Integer(status)} }}
end
burst = [20, 1024].product([5, 20]).map do |limit, count|
  errors = File.readlines("error.#{limit}.#{count}", chomp: true).map { |l| l.sub(/\d+#\d+: (\*\d+ )?/, "").sub(/, client:.*/, "") }
  {limit:, count:, **read.("burst.#{limit}.#{count}"), errors: errors.tally}
end
lines, message = File.readlines("limited", chomp: true).first.strip.split(" ", 2)
puts JSON.pretty_generate({nginx: "1.30.6", puma: "7.2.0", reuse:, burst:, limited: {lines: Integer(lines), message:}, warning: File.readlines("warning", chomp: true).first.sub(/\d+#\d+: /, "")})
