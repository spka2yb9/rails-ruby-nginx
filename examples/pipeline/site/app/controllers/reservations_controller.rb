class ReservationsController < ApplicationController
  def create
    event = Event.find(params[:event_id])
    return head :conflict if event.full?

    reservation = event.reservations.create!(name: params.expect(:name))
    EntryCodeJob.perform_later(reservation)
    redirect_to reservation, status: :see_other
  end

  def show = render(plain: "予約番号 #{params[:id]}")
end
