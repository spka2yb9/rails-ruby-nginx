class EventsController < ApplicationController
  def index = @events = Event.all

  def show = @event = Event.find(params[:id])
end
