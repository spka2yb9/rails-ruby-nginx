class Api::EventsController < ApplicationController
  def index
    render json: Event.all.map { |event| event.to_h.slice(:id, :title) }
  end

  def show
    event = Event.find(params[:id])
    render json: {
      id: event.id,
      title: event.title,
      schedule: event.schedule,
      seats_left: event.seats_left
    }
  end
end
