# frozen_string_literal: true

# 会場の空き枠2,000件を4つの方法で保存し、SQLの本数と時間を記録する。
require "active_record"
require "json"
ActiveRecord::Base.establish_connection(
  adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")),
  username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"
)
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table :venue_slots, force: true do |t|
    t.integer :venue_id, null: false
    t.datetime :starts_at, null: false
    t.string :state, null: false
    t.timestamps
    t.index [:venue_id, :starts_at], unique: true
  end
end
require_relative "venue_slot"

START = Time.utc(2027, 8, 1)
def row(number, state = "open") = { venue_id: number % 20 + 1, starts_at: START + number / 20 * 3600, state: }
ROWS = Array.new(2000) { |i| row(i) }
VenueSlot.create!(row(0)) && VenueSlot.delete_all # モデルの準備にかかる時間を除く

def measure
  sql = Hash.new(0)
  watch = lambda { |*, payload|
    next if payload[:name] == "SCHEMA"

    sql[payload[:sql][/\A(\w+)/, 1].upcase] += 1
  }
  started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
  ActiveSupport::Notifications.subscribed(watch, "sql.active_record") { yield }
  { inserts: sql["INSERT"], commits: sql.key?("COMMIT") ? sql["COMMIT"] : sql["INSERT"], seconds: Process.clock_gettime(Process::CLOCK_MONOTONIC) - started }
end
WAYS = {
  each: -> { ROWS.each { |r| VenueSlot.create!(r) } },
  together: -> { VenueSlot.transaction { ROWS.each { |r| VenueSlot.create!(r) } } },
  insert_all: -> { ROWS.each_slice(1000) { |slice| VenueSlot.insert_all(slice) } }
}.freeze
runs = WAYS.map do |way, work|
  tries = Array.new(5) do
    VenueSlot.delete_all
    measure(&work)
  end
  abort "#{way}: #{VenueSlot.count}件しか保存されていません" unless VenueSlot.count == 2000
  { way:, **tries.min_by(5) { |t| t[:seconds] }[2] }
end
runs.each { |r| r[:seconds] = r[:seconds].round(3) }

# 翌日のデータ。100件は状態が変わり、100件は新しい枠、1,900件は前の日と同じ。
before = VenueSlot.pluck(:venue_id, :starts_at, :state, :updated_at).to_h { |v, s, *rest| [[v, s], rest] }
sleep 1
next_day = ROWS.each_with_index.map { |r, i| i < 100 ? r.merge(state: "closed") : r } + Array.new(100) { |i| row(2000 + i) }
upsert = measure { SlotImport.write(next_day) }
after = VenueSlot.pluck(:venue_id, :starts_at, :state, :updated_at).to_h { |v, s, *rest| [[v, s], rest] }
changed = after.count { |key, (state, _)| before[key] && before[key][0] != state }
touched = after.count { |key, (_, at)| before[key] && before[key][1] != at }

# 値の間違い。create! はバリデーションで止まり、insert_all は保存する。
wrong = row(9000, "opne")
message = begin
  VenueSlot.create!(wrong)
rescue ActiveRecord::RecordInvalid => e
  e.message
end
VenueSlot.insert_all([wrong])
sample = nil
grab = ->(*, payload) { sample = payload[:sql] if payload[:sql].start_with?("INSERT") }
ActiveSupport::Notifications.subscribed(grab, "sql.active_record") { VenueSlot.upsert_all([row(0)], update_only: [:state]) }

puts JSON.pretty_generate(
  rails: ActiveRecord.version.to_s, runs:,
  upsert: { inserts: upsert[:inserts], seconds: upsert[:seconds].round(3), total: after.size, added: after.size - before.size, changed:, touched: },
  wrong: { message:, saved: VenueSlot.where(state: "opne").count }, sql: sample
)
