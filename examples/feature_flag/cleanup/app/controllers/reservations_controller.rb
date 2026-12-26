class ReservationsController < ApplicationController
  before_action { @event = Event.find(params[:event_id]) }

  def new
    @reservation = @event.reservations.new
  end

  def show
    @reservation = @event.reservations.find(params[:id])
  end

  #region create
  def create
    form = params.expect(reservation: %i[name car_visit])
    @reservation = @event.reservations.new(form)

    ticket = BookingIntake.call(event: @event, account: current_account,
                                name: @reservation.name, source: "web",
                                car_visit: @reservation.car_visit)
    ParkingGuideJob.perform_later(ticket) if ticket.car_visit?
    redirect_to [@event, ticket]
  end
  #endregion
end
