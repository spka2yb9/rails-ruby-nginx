# frozen_string_literal: true

# 完了画面に会場の地図を表示する予約アプリケーション（v9）
require_relative "../measure_app/app"
require "net/http"
require "base64"
require_relative "venue_map"

ActionController::Base.prepend_view_path("#{__dir__}/views")

class EventsController < ApplicationController
  skip_before_action :require_account
  def show
    @event = Event.find(params[:id])
    @left = @event.capacity - @event.reservations.confirmed.count
  end
end

class ReservationsController < ApplicationController
  def create
    event = Event.find(params[:event_id])
    reservation = BookingIntake.call(event:, account: @account, name: params[:name], source: "web")
    redirect_to "/reservations/#{reservation.id}", status: :see_other
  end

  #region show
  def show
    @reservation = @account.reservations.find(params[:id])
    @map = VenueMap.data_url(@reservation.event)
  end
  #endregion
end

EventsApp.config.log_level = ENV.fetch("RAILS_LOG_LEVEL", "info").to_sym
EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: "rails/health#show"
  post "/login/:id", to: "logins#create"
  get "/events/:id", to: "events#show"
  post "/events/:event_id/reservations", to: "reservations#create"
  get "/reservations/:id", to: "reservations#show"
end
run EventsApp
