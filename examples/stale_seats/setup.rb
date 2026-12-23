# frozen_string_literal: true

require_relative "../measure_app/app"
require "action_dispatch/testing/integration"
require "active_support/testing/time_helpers"
EventsApp.config.cache_store = :redis_cache_store, {url: ENV.fetch("REDIS_URL")}
EventsApp.initialize!

class Event
  def seats_left = capacity - reservations.confirmed.count
  def open_for_changes?(now = Time.current) = now < closes_at
end
require_relative "seats"
require_relative "pages"
require_relative "cache_errors"

ApplicationController.prepend_view_path File.join(__dir__, "views")
EventsApp.routes.draw do
  post "/login/:id", to: "logins#create"
  %w[plain by_event by_seats for_minute shared].each { |way| get "/#{way}/events/:id", to: "pages/#{way}#show" }
  %w[plain shared].each { |way| get "/#{way}/ticket", to: "tickets/#{way}#show" }
  get "/ignored/ticket", to: "tickets/shared#show"
  %w[whole split].each { |way| get "/#{way}/events/:id/top", to: "tops/#{way}#show" }
  get "/cached/events/:id", to: "pages/cached#show"
  post "/limited", to: "limited#create"
end

OPENS_AT = Time.zone.local(2027, 7, 10, 12)
ACCOUNTS = {"伊藤" => 2, "青木 葵" => 3, "森" => 4}.freeze
unless ActiveRecord::Base.connection.table_exists?(:events)
  LabTables.create
  LabTables.fill(members: 320)
end

# 確定した予約を booked 件にそろえ、キャッシュを削除する。
def prepare_seats(booked)
  Rails.cache.clear
  BookingChange.delete_all
  Reservation.delete_all
  Event.where(id: 12).update_all(created_at: OPENS_AT - 9.days, updated_at: OPENS_AT - 9.days)
  Reservation.insert_all!(Array.new(booked) { |i| {event_id: 12, account_id: i + 10, name: "参加者#{i + 1}", created_at: OPENS_AT - 1.day} }) if booked.positive?
end
def event = Event.find(12)
def book(id, name = "参加者") = BookingIntake.call(event:, account: Account.find(id), name:, source: "web")

# ブロックの間に実行したSQL、キャッシュの操作、描画の回数を記録する。
def watch
  seen = {sql: [], cache: [], rendered: 0}
  handlers = {
    "sql.active_record" => ->(p) { seen[:sql] << p[:sql] unless %w[SCHEMA TRANSACTION].include?(p[:name]) },
    /\Acache_.*\.active_support\z/ => ->(p, name) { seen[:cache] << name[/cache_(\w+)/, 1] },
    "render_template.action_view" => ->(_) { seen[:rendered] += 1 }
  }
  subscribers = handlers.map do |pattern, handler|
    ActiveSupport::Notifications.subscribe(pattern) { |name, _, _, _, p| handler.arity == 1 ? handler.call(p) : handler.call(p, name) }
  end
  [yield, seen]
ensure
  subscribers&.each { |s| ActiveSupport::Notifications.unsubscribe(s) }
end
