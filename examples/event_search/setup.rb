# frozen_string_literal: true

require_relative "../guide_assignments/defaults"
# 画面から受け取った日付を、アプリのタイムゾーン（東京）の日付として扱う。
ActiveRecord::Base.time_zone_aware_attributes = true
require "action_view/railtie"
require_relative "../member_setup"
require_relative "../guide_assignments/create_guides"
require_relative "../event_forms/schedule/create_schedule_items"

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end

DB = ActiveRecord::Base.lease_connection
ActiveRecord::Migration.verbose = false
ActiveModel::SecurePassword.min_cost = true
DB.change_table(:events) do |t|
  t.string :title, null: false
  t.string :kind, null: false, default: "venue"
  t.datetime :starts_at, null: false
end
DB.add_column(:reservations, :created_at, :datetime, null: false, default: "2027-07-01 00:00:00")
CreateGuideAssignments.migrate(:up)
CreateScheduleItems.migrate(:up)
# 進行表の行ごとに、担当する解説員を選べるようにした。決まっていない行は NULL にする。
DB.add_reference(:schedule_items, :guide, foreign_key: true)
[Event, Reservation].each(&:reset_column_information)
require_relative "../guide_assignments/models"
require_relative "models"

PASSWORD = SecureRandom.hex(18)
PEOPLE = {1 => "ito", 2 => "aoki", 3 => "mori", 4 => "host", 5 => "other"}.freeze
NAMES = {1 => "伊藤", 2 => "青木 葵", 3 => "森"}.freeze
# id、イベント名、種類、開始時刻、定員、主催者。写真教室だけ、別の主催者が担当する。
EVENTS = [
  [3, "昨年の天体観測会", "venue", "2026-08-22 19:00", 20, 4],
  [12, "流星群の観測会", "venue", "2027-08-12 20:00", 300, 4],
  [7, "夜の天体観測会", "venue", "2027-08-21 19:00", 3, 4],
  [9, "星図を読む会", "venue", "2027-08-22 18:00", 10, 4],
  [26, "夜明け前の木星を見る会", "venue", "2027-08-23 04:00", 10, 4],
  [21, "オンライン星空案内", "online", "2027-09-04 20:00", 50, 4],
  [25, "90分で学ぶ秋の星座", "online", "2027-09-11 20:00", 50, 4],
  [24, "晴天率90%の高原で星を見る", "venue", "2027-10-02 18:00", 20, 4],
  [8, "写真教室", "venue", "2027-08-28 13:00", 5, 5]
].freeze
GUIDES = [[1, "西川", "星座"], [2, "岡田", "望遠鏡"], [3, "三浦", "天体写真"], [4, "藤田", "月の観察"]].freeze
ASSIGNED = {7 => [1, 2, 3], 8 => [3], 9 => [1], 12 => [4]}.freeze

# 使うテーブルを空にして、IDを1から振り直す。
def seed(events: EVENTS)
  db = ActiveRecord::Base.lease_connection # forkした子プロセスでは、親と別の接続になる
  db.truncate_tables(*%w[booking_changes reservations schedule_items guide_assignments guides logins events accounts])
  PEOPLE.each { |id, name| Account.create!(id:, email: "#{name}@example.com", password: PASSWORD) }
  Guide.insert_all!(GUIDES.map { |id, name, specialty| {id:, name:, specialty:, email: "guide#{id}@example.com"} })
  return if events.empty?

  Event.insert_all!(events.map { |id, title, kind, at, capacity, organizer_id|
    at = Time.zone.parse(at)
    {id:, title:, kind:, starts_at: at, closes_at: at - 25.hours, capacity:, organizer_id:}
  })
  GuideAssignment.insert_all!(ASSIGNED.slice(*events.map(&:first)).flat_map { |event_id, ids| ids.map.with_index { |guide_id, position| {event_id:, guide_id:, position:} } })
end

def book(event_id, account_id, status = "confirmed", at = nil)
  Reservation.create!({event_id:, account_id:, status:, name: NAMES.fetch(account_id), created_at: at}.compact)
end

MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  resources :events, only: :index
end
