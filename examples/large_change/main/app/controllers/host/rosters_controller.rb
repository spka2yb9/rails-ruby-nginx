class Host::RostersController < ApplicationController
  def show
    @event = current_account.hosted_events.find(params[:event_id])
    @reservations = @event.reservations.confirmed.order(:id)
  end
end
