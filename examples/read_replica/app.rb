# frozen_string_literal: true

require_relative "application_record"

class Event < ApplicationRecord
  has_many :reservations
end
class Reservation < ApplicationRecord
  belongs_to :event
end
require_relative "event_totals"

class ApplicationController < ActionController::Base
  # 切り替えの設定がないときは、GETの SELECT をすべてレプリカで実行する。
  around_action(if: -> { !SELECTOR && request.get? }) { |_, action| ActiveRecord::Base.connected_to(role: :reading, &action) }
  # 記録のために、処理に使ったDBとエラーの内容を返す。
  rescue_from(ActiveRecord::ActiveRecordError) { |e| render json: {error: e.class.name, message: e.message.lines.first.strip}, status: :internal_server_error }

  private

  def database = "db0#{ActiveRecord::Base.lease_connection.select_value("SELECT @@server_id")}"
  def member = request.headers["X-Member"]
end
class ReservationsController < ApplicationController
  def create
    Event.find(7).reservations.create!(name: member)
    render json: {database:}, status: :created
  end

  def index = render(json: {database:, names: Reservation.where(name: member).pluck(:name)})
end
class RostersController < ApplicationController
  def show = render(json: {database:, names: Event.find(params[:event_id]).reservations.order(:id).pluck(:name)})
end
class EventsController < ApplicationController
  #region views
  def show
    @event = Event.find(params[:id])
    @event.increment!(:views)
  end
  #endregion

  private

  def default_render(*) = render(json: {database:, views: @event.views})
end
Rails.application.routes.draw do
  resources(:reservations, only: %i[index create])
  resources(:events, only: :show) { resource :roster, only: :show }
end
