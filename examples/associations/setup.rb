# frozen_string_literal: true

require_relative "../measure_app/app"
require "action_dispatch/testing/integration"
EventsApp.initialize!
require_relative "readers"

class RostersController < ApplicationController
  def show
    @event = @account.hosted_events.find(params[:event_id])
    @tickets = READERS.fetch(params[:read].to_sym).call(@event)
    @tickets = @tickets.strict_loading if params[:strict]
  end
end
ApplicationController.prepend_view_path File.join(__dir__, "views")
EventsApp.routes.draw do
  post "/login/:id", to: "logins#create"
  get "/events/:event_id/roster", to: "rosters#show"
end

# 3人、30人、300人のイベント。3人に1人は、主催者が名前を2回変更した。
EVENT_IDS = {3 => 7, 30 => 8, 300 => 12}.freeze
require_relative "../spans/names"
NAMES = ["伊藤", "青木 葵", "森", *lab_names(297)].freeze
unless ActiveRecord::Base.connection.table_exists?(:events)
  LabTables.create
  ActiveRecord::Schema.define { add_column :reservations, :note, :text }
  LabTables.fill(members: 300)
  closes_at = Time.zone.local(2027, 8, 11, 18)
  Event.insert_all!([[7, "夜の天体観測会"], [8, "写真教室"]].map { |id, title| {id:, title:, organizer_id: 1, capacity: 300, closes_at:, created_at: closes_at, updated_at: closes_at} })
  booked_at = Time.zone.local(2027, 7, 1, 12)
  EVENT_IDS.each do |count, event_id|
    Reservation.insert_all!(Array.new(count) { |i| {event_id:, account_id: i + 2, name: NAMES[i], note: "双眼鏡を借りたいです。" * 5, created_at: booked_at + i.minutes} })
    ids = Reservation.where(event_id:).order(:id).pluck(:id, :account_id)
    BookingChange.insert_all!(ids.each_with_index.flat_map do |(reservation_id, actor_id), i|
      first = [{reservation_id:, actor_id:, action: "booked", created_at: booked_at + i.minutes}]
      first + Array.new(i % 3 == 0 ? 2 : 0) { |n| {reservation_id:, actor_id: 1, action: "renamed", created_at: booked_at + (n + 1).days} }
    end)
  end
  ActiveRecord::Base.connection.execute("ANALYZE TABLE reservations, booking_changes")
end
