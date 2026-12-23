# frozen_string_literal: true

# 架空のアクセスログ requests.json を、booking_indicator.rb で集計して結果を残す。
require "json"
require_relative "booking_indicator"

source = JSON.parse(File.read(File.join(__dir__, "requests.json")), symbolize_names: true)
percents = (5..100).step(5).to_a
waits = source[:waits].to_h { |w| [w[:id], percents.map { BookingIndicator.percentile(w[:ms], _1) }] }
read = lambda do |column|
  source[:lines].select { _1[column] }.map { |l| Line.new(**l.slice(:method, :path, :ms), status: l[column]) }
end
rates = {status: "balancer", rails: "rails"}.to_h do |column, place|
  lines = read.(column)
  [place, {any: BookingIndicator.rate(lines).round(3), soon: BookingIndicator.rate(lines, within: 2000).round(3)}]
end
budgets = [[10_000, 990], [10_000, 995], [10_000, 999], [2_000, 995]].map do |total, permille|
  [total, permille, BookingIndicator.error_budget(total, Rational(permille, 1000))]
end
abort "期待した値と違います" unless rates["balancer"][:any] == 0.7 && budgets[1].last == 50
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate({ruby: RUBY_VERSION, percents:, waits:, rates:, budgets:}) + "\n")
puts File.read(File.join(__dir__, "records.json"))
