# frozen_string_literal: true

# 湖畔ホテルの過去の請求書を作り直し、消費税額の計算、料金の保存、訂正の方法ごとに、金額がどう変わるかを記録する。
require "open3"
require "active_support/testing/time_helpers"
require_relative "app"
require_relative "tables"
include ActiveSupport::Testing::TimeHelpers

# 観測会を開いた日と、渡した数。資料もクッキーも1人に1つずつ渡した。
GUESTS = {
  "2027-03-06" => 10, "2027-03-13" => 13, "2027-03-20" => 7, "2027-03-27" => 12,
  "2027-05-01" => 12, "2027-05-08" => 9, "2027-05-15" => 14, "2027-05-22" => 11, "2027-05-29" => 8
}.freeze
HANDOUT = {item: "資料", unit_price: 500, tax_rate: 10, reduced: false}.freeze
COOKIE = {item: "クッキー", reduced: true}.freeze
MARCH = Date.new(2027, 3)
MAY = Date.new(2027, 5)

def prepare
  InvoiceTables.create
  hotel = Customer.create!(id: 304, name: "湖畔ホテル")
  GUESTS.each { |date, quantity| %w[資料 クッキー].each { |item| hotel.usages.create!(used_on: date, item:, quantity:) } }
  Price.create!(starts_on: "2027-01-01", **HANDOUT)
  Price.create!(starts_on: "2027-01-01", unit_price: 270, tax_rate: 8, **COOKIE)
  hotel
end

def add_prices
  Price.create!(starts_on: "2027-04-01", unit_price: 252, tax_rate: 1, **COOKIE)
  Price.create!(starts_on: "2029-04-01", unit_price: 270, tax_rate: 8, **COOKIE)
end

def issue(date, ...) = travel_to(Time.zone.parse("#{date} 10:00")) { Invoice.issue!(...) }

def show(invoice)
  invoice = Invoice.find(invoice.id)
  {
    number: invoice.number, issued_on: invoice.issued_on, customer: invoice.customer_name, issuer: invoice.issuer,
    lines: invoice.lines.order(:id).map { |l| l.slice(:used_on, :item, :quantity, :unit_price, :tax_rate, :reduced).merge(amount: l.amount) },
    totals: invoice.totals.map { |rate, sum| {rate:, **sum} }
  }
end

def error_of
  yield
  nil
rescue ActiveRecord::ActiveRecordError => e
  {class: e.class.name, message: e.message}
end

def rspec(env = {})
  output, = Open3.capture2e(env, "bundle", "exec", "rspec", "spec/invoice_spec.rb", chdir: __dir__)
  {summary: output[/^\d+ examples.*$/], diff: output.lines.grep(/^\s+[-+]\{?\d/).map(&:strip)}
end

# 3月分: 料金の行を上書きした場合と、適用開始日の違う行を足した場合
hotel = prepare
Price.find_by!(item: "クッキー").update!(unit_price: 252, tax_rate: 1)
overwritten = show(issue("2027-06-21", hotel, MARCH))
hotel = prepare
add_prices
tests = {fixed: rspec, per_line: rspec("TAX_CODE" => "./per_line")}
dated = show(issue("2027-06-21", hotel, MARCH))
boundary = %w[2027-03-31 2027-04-01 2029-03-31 2029-04-01].map { |date| [date, *Price.on("クッキー", date).values_at(:unit_price, :tax_rate)] }

# 5月分: 端数を処理する単位を変える
may = issue("2027-05-31", hotel, MAY)
taxes = may.lines.order(:id).map do |line|
  rate = line.tax_rate
  {unit: line.unit_price * rate / (100 + rate) * line.quantity, line: line.amount * rate / (100 + rate)}
end
require_relative "per_unit"
per_unit = may.tax
sent = show(may)

# 5月15日の数を14から12に直す: 発行した行を書き換える場合と、2枚目の請求書を足す場合
errors = {
  readonly: error_of { may.lines.where(used_on: "2027-05-15").first.update!(quantity: 12) },
  twice: error_of { Invoice.issue!(hotel, MAY) }
}
hotel.usages.where(used_on: "2027-05-15").update_all(quantity: 12)
second = issue("2027-06-21", hotel, MAY, version: 2)
added = [show(may), show(second)]
InvoiceLine.where(invoice_id: second.id).delete_all
Invoice.where(id: second.id).delete_all
may.lines.where(used_on: "2027-05-15").update_all(quantity: 12)
rewritten = [show(may)]

puts JSON.pretty_generate({
  ruby: RUBY_VERSION, rails: ActiveRecord.version.to_s, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
  march: {overwritten:, dated:}, may: sent, taxes:, per_unit:, fix: {rewritten:, added:}, errors:, boundary:, tests:
})
