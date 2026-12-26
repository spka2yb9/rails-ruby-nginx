# frozen_string_literal: true

require_relative "../guide_assignments/defaults"
# 日時の入力欄の値を、アプリのタイムゾーン（東京）の時刻として読む。
ActiveRecord::Base.time_zone_aware_attributes = true
require "action_view/railtie"
I18n.load_path << File.expand_path("ja.yml", __dir__)
require_relative "../member_setup"
require_relative "../guide_assignments/row_log"

ApplicationRecord = ActiveRecord::Base
DB = ActiveRecord::Base.lease_connection
ActiveRecord::Migration.verbose = false
ActiveModel::SecurePassword.min_cost = true
DB.change_table(:events) do |t|
  t.string :title, null: false
  t.datetime :starts_at, null: false
end
[Event, Reservation].each(&:reset_column_information)

# この章で使う日時は、イベントの当日の時刻だけを書く。
def at(day, time) = Time.zone.parse("2027-#{day} #{time}")

PASSWORD = SecureRandom.hex(18)
PEOPLE = {1 => "ito", 2 => "aoki", 3 => "mori", 4 => "host", 5 => "other"}.freeze
NAMES = {1 => "伊藤", 2 => "青木 葵", 3 => "森"}.freeze
SCHEDULE = [
  [1, 7, at("08-21", "19:00"), "受付と説明"], [2, 7, at("08-21", "19:30"), "月の観察"],
  [3, 7, at("08-21", "20:15"), "星座の話"], [4, 8, at("08-28", "13:00"), "カメラの使い方"]
].freeze

# 使うテーブルを空にして、IDを1から振り直す。
def seed(booked: [])
  db = ActiveRecord::Base.lease_connection # forkした子プロセスでは、親と別の接続になる
  db.truncate_tables(*(%w[booking_changes reservations schedule_items logins events accounts] & db.tables))
  PEOPLE.each { |id, name| Account.create!(id:, email: "#{name}@example.com", password: PASSWORD) }
  Event.create!(id: 7, title: "夜の天体観測会", starts_at: at("08-21", "19:00"), closes_at: at("08-20", "18:00"), capacity: 3, organizer_id: 4)
  Event.create!(id: 8, title: "写真教室", starts_at: at("08-28", "13:00"), closes_at: at("08-27", "18:00"), capacity: 5, organizer_id: 5)
  booked.each { |account_id| Reservation.create!(event_id: 7, account_id:, name: NAMES[account_id]) }
  return unless db.table_exists?(:schedule_items)

  ScheduleItem.insert_all!(SCHEDULE.map { |id, event_id, starts_at, title| {id:, event_id:, starts_at:, title:} })
end

# 主催者としてログインし、進行表のフォームを送信する。
class Desk
  attr_reader :session
  delegate :response, to: :session

  def initialize(id = 4)
    @session = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
    send_form(:post, "/login", email: Account.find(id).email, password: PASSWORD)
  end

  def send_form(verb, path, **params)
    session.get "/form"
    session.public_send(verb, path, params: {**params, authenticity_token: response.body})
    response.status
  end
end

MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  resources :events, only: %i[show edit update] do
    patch :schedule, on: :member, to: "schedules#update"
    resources :signups, only: %i[new create]
  end
end
