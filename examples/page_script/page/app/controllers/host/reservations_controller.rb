class Host::ReservationsController < ApplicationController
  skip_before_action :require_account

  def index
    @event = Event.find(params[:event_id])
    respond_to do |format|
      format.html
      format.json { render json: @event.names.map { {name: it} } }
    end
  end
end
