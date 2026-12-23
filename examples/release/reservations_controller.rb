class ReservationsController < ApplicationController
  def create
    reservation = Reservation.create!(event_id: params[:event_id], name: params.expect(reservation: [:name])[:name])
    session[:reservation_id] = reservation.id
    redirect_to "/reservations/#{reservation.id}", status: :see_other
  end

  def show
    return head :not_found unless params[:id].to_i == session[:reservation_id]
    reservation = Reservation.find(params[:id])
    label = ENV.fetch("RECEIPT_LABEL")
    render plain: "#{label} #{reservation.id}"
  end
end
