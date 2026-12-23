# frozen_string_literal: true

require_relative "../waiting_tools/rails_app"

class EventsApp
  #region tags
  # config/application.rb
  config.log_tags = [:request_id]
  config.active_record.query_log_tags_enabled = true
  config.active_record.query_log_tags = [
    :controller, :action,
    { request_id: ->(context) { context[:controller]&.request&.request_id } }
  ]
  #endregion
end

class EventsController < ActionController::Base
  rescue_from(ActiveRecord::RecordNotFound) { render plain: "このイベントはありません", status: :not_found }

  def show
    event = Event.find(params[:id])
    taken = event.reservations.count
    sleep Float(ENV.fetch("SHOW_WAIT", "0"))
    render plain: "#{event.title}　残り#{event.capacity - taken}席"
  end

  # サイズの大きい名簿。CSV形式の文字列を返す。
  def roster
    sleep 0.6 if params[:slow]
    render plain: "予約番号,名前\n" + (1..Integer(params[:rows], 10)).map { |i| "#{i},参加者#{i}\n" }.join
  end
end
class ReservationsController < ActionController::Base
  def create
    reservation = Event.find(params[:event_id]).reservations.create!(name: "見本")
    redirect_to "/reservations/#{reservation.id}", status: :see_other
  end
end

EventsApp.initialize!
EventsApp.routes.draw do
  get "/up", to: ->(_) { [200, {}, ["ok"]] }
  get "/events/:id", to: "events#show"
  get "/events/:id/roster", to: "events#roster"
  post "/events/:event_id/reservations", to: "reservations#create"
end
run EventsApp
