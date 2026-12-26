class EventsController < ApplicationController
  skip_before_action :require_account

  def index
    @events = Event.order(:id)
  end

  def show
    @event = Event.find(params[:id])
  end
end
