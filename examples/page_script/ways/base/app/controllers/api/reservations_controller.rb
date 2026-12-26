class Api::ReservationsController < ApplicationController
  def create
    event = Event.find(params[:event_id])
    ticket = BookingIntake.call(event:, account: nil, name: params.expect(:name), source: "web")
    render json: {id: ticket.id}, status: :created
  rescue Reservation::Conflict
    render json: {message: "満席です"}, status: :conflict
  end
end
