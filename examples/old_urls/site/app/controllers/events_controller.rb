class EventsController < ApplicationController
  def index
    @events = Event.where("closes_at > ?", Time.current).order(:starts_at)
    @events = @events.where(organization_id: params[:organization_id]) if params[:organization_id]
  end

  def show = @event = Event.find(params[:id])
end
