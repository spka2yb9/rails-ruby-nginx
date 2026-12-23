class EventsController < ApplicationController
  def show
    event = Event.find_by(id: params[:id])
    if event
      render plain: event.name
    else
      render plain: "このイベントはありません", status: :not_found
    end
  end
end
