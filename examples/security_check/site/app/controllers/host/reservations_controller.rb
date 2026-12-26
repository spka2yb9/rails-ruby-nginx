class Host::ReservationsController < ApplicationController
  def index
    @event = @account.hosted_events.find(params[:event_id])
    respond_to do |format|
      format.html
      format.json { render json: @event.reservations.order(:id).map { {name: it.name} } }
    end
  end
end
