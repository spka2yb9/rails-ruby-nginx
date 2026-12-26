class ReservationsController < ApplicationController
  def create
    event = Event.find(params[:event_id])
    ticket = BookingIntake.call(event:, account: current_account, name: params.expect(:name), source: "web")
    render json: {id: ticket.id, account: current_account.id}, status: :created
  end
end
