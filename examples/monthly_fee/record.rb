# frozen_string_literal: true

# 会費を毎月1日に請求する会員の、8月の1か月間を試す。請求の結果の通知を順番に渡し、1時間ごとに usable? を調べる。
require "active_record"
require "active_support/all"
require "json"

Time.zone = "Tokyo"
# Railsのアプリでは最初から有効になっている設定。日時のカラムを日本時間で読み書きする。
ActiveRecord::Base.time_zone_aware_attributes = true
ActiveRecord::Base.establish_connection(
  adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")), username: "recorder",
  password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"
)
class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end
class Account < ApplicationRecord
end
require_relative "tables"
require_relative "subscription"
FeeTables.create

def time(day, hour = 10) = Time.zone.local(2027, 8, day, hour)
AUGUST = Date.new(2027, 8, 1)
FROM, TO = time(1, 0), Time.zone.local(2027, 9, 1)
SCENES = {
  paid: [[time(1), :paid]],
  recovered: [[time(1), :failed], [time(4), :paid]],
  failed: [[time(1), :failed], [time(4), :failed], [time(7), :failed]],
  cancelled: [[time(1), :paid], [time(10), :cancelled]]
}.freeze

# 7月分まで支払った会員。
def member(model, name)
  account = Account.create!(email: "#{name}@example.com")
  model.create!(account_id: account.id, provider_id: "sub_#{name}", idempotency_key: "join_#{name}", paid_until: FROM)
end

def try(model, name, events)
  member = member(model, name)
  rest = events.dup
  usable = (0...(TO - FROM).to_i / 3600).map do |hour|
    now = FROM + hour.hours
    while rest.any? && rest.first[0] <= now
      at, kind = rest.shift
      member.pay!(AUGUST, amount: 500, provider_id: "pay_#{name}") if kind == :paid
      member.update!(cancelled_at: at) if kind == :cancelled
    end
    member.usable?(now)
  end
  # 申し込めた時間の始まりと終わりを、8月1日0時からの時間数で残す。
  spans = usable.each_with_index.chunk_while { |(a, _), (b, _)| a == b }.select { |run| run[0][0] }
  {
    usable: spans.map { |run| [run[0][1], run[-1][1] + 1] },
    after: member.usable?(TO),
    paid_until: member.reload.paid_until.strftime("%-m月%-d日"),
    events: events.map { |at, kind| {hour: ((at - FROM) / 3600).to_i, kind:} }
  }
end

ways = {strict: StrictSubscription, grace: Subscription}
scenes = SCENES.to_h { |name, events| [name, ways.to_h { |way, model| [way, try(model, "#{name}_#{way}", events)] }] }

# 8月分の支払いの通知が2回届く。
twice = {extend: ->(m) { m.extend! }, pay: ->(m) { m.pay!(AUGUST, amount: 500, provider_id: "pay_twice") }}.to_h do |way, notice|
  member = member(Subscription, "twice_#{way}")
  [way, Array.new(2) { notice.call(member); member.reload.paid_until.strftime("%-m月%-d日") }]
end
rows = MonthlyPayment.joins(:subscription).where(subscriptions: {provider_id: "sub_twice_pay"}).count

# 入会のボタンを2回押す。ミナト決済に依頼する前なので、まだ申し込めない。
newcomer = Account.create!(email: "newcomer@example.com")
contracts = Array.new(2) do
  Subscription.create_or_find_by!(account_id: newcomer.id) do |row|
    row.assign_attributes(idempotency_key: SecureRandom.uuid, paid_until: TO)
  end
end
joined = {rows: Subscription.where(account_id: newcomer.id).count, same: contracts.uniq.one?, usable: contracts[0].usable?(FROM)}

# 31日に始めた会員の、次からの請求日。
start = Date.new(2027, 1, 31)
from_previous = [start]
3.times { from_previous << from_previous.last.next_month }
from_start = (0..3).map { |n| start >> n }

records = {
  ruby: RUBY_VERSION, rails: ActiveRecord.version.to_s, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
  hours: ((TO - FROM) / 3600).to_i, scenes:, twice:, rows:, joined:,
  dates: {from_previous:, from_start:}.transform_values { |days| days.map { |d| d.strftime("%-m月%-d日") } }
}
puts JSON.pretty_generate(records)
