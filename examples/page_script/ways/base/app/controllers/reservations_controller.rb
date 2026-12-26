class ReservationsController < ApplicationController
  def create
    @event = Event.find(params[:event_id])
    BookingIntake.call(event: @event, account: nil, name: params.expect(:name), source: "web")
    redirect_to @event, notice: "受け付けました", status: :see_other
  rescue Reservation::Conflict
    flash.now[:alert] = "満席です"
    render "events/show", status: :conflict
  end
end
