# frozen_string_literal: true

# 60件のイベントと解説員を用意し、一覧のHTMLをキャッシュする。
require_relative "../measure_app/app"
require "action_dispatch/testing/integration"
require "active_support/testing/time_helpers"
EventsApp.config.cache_store = :redis_cache_store, {url: ENV.fetch("REDIS_URL")}
EventsApp.initialize!

DB = ActiveRecord::Base.lease_connection
def create_tables
  LabTables.create
  ActiveRecord::Schema.define do
    change_table :events do |t|
      t.datetime :starts_at, null: false
      t.text :summary, null: false
    end
    create_table(:guides) { |t| t.string :name, null: false }
    create_table :guide_assignments do |t|
      t.references :event, null: false, foreign_key: true, index: false
      t.references :guide, null: false, foreign_key: true
      t.integer :position, null: false, default: 0
      t.index [:event_id, :guide_id], unique: true
    end
  end
end

class Event
  has_many :guide_assignments, -> { order(:position) }
  has_many :guides, through: :guide_assignments
  def seats_left = capacity - reservations.confirmed.count
end
class GuideAssignment < ActiveRecord::Base
  belongs_to :event
  belongs_to :guide
end
require_relative "guide"

OPENS_AT = Time.zone.local(2027, 7, 10, 12)
TITLES = %w[夜の天体観測会 写真教室 星図を読む会 子ども工作教室 星座を探す会 望遠鏡の使い方講座].freeze
SUMMARY = "夏の星座と土星の環を、望遠鏡で順番に観察します。雨の場合は、当日の15時に中止か開催かをメールでお知らせします。\n\n初めての方も参加できます。虫よけと懐中電灯をお持ちください。"

# イベントは、1日に1件ずつ7月11日から始まる。締め切りは前日の18時。渡辺さんは10件に1件を担当する。
def fill
  Account.insert_all!([{id: 1, email: "host@example.test"}])
  Guide.insert_all!(%w[西川 岡田 三浦 藤田 渡辺].each_with_index.map { |name, i| {id: i + 1, name:} })
  Event.insert_all!((1..60).map do |id|
    starts_at = Time.zone.local(2027, 7, 10, 19) + id.days
    {id:, organizer_id: 1, title: TITLES[id % 6], capacity: 300, summary: SUMMARY, starts_at:, closes_at: starts_at - 25.hours,
     created_at: OPENS_AT - 9.days, updated_at: OPENS_AT - 9.days}
  end)
  GuideAssignment.insert_all!((1..60).flat_map do |id|
    [id % 4 + 1, id % 10 == 3 ? 5 : (id + 1) % 4 + 1].each_with_index.map { |guide_id, position| {event_id: id, guide_id:, position:} }
  end)
end

# ブロックの間に実行したSQLと、Redisから読み取った回数を数える。
def watch
  seen = {sql: 0, reads: 0, milliseconds: 0}
  handlers = {
    "sql.active_record" => ->(p, _) { seen[:sql] += 1 unless %w[SCHEMA TRANSACTION].include?(p[:name]) },
    /\Acache_read(_multi)?\.active_support\z/ => ->(_, _) { seen[:reads] += 1 },
    "process_action.action_controller" => ->(p, ms) { seen.merge!(milliseconds: ms, exception: p[:exception]) }
  }
  subscribers = handlers.map do |pattern, handler|
    ActiveSupport::Notifications.monotonic_subscribe(pattern) { |_, from, to, _, p| handler.call(p, (to - from) * 1000) }
  end
  [yield, seen]
ensure
  subscribers&.each { |s| ActiveSupport::Notifications.unsubscribe(s) }
end
