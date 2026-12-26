class EventsController < ApplicationController
  skip_before_action :require_account

  def index = @events = Event.all

  def show = @event = Event.find(params[:id])
end
