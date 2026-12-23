class ReservationsController < ApplicationController
  def create
    event = Event.find(params[:event_id])
    entry_code = format("A%03d", event.reservations.count + 1)
    reservation = event.reservations.create!(name: params[:name], entry_code:)
    EntryCodeJob.perform_later(reservation)
    redirect_to "/reservations/#{reservation.id}", status: :see_other
  end

  def show
    reservation = Reservation.find(params[:id])
    place = "#{reservation.event.place}（地図 #{Rails.configuration.x.map['style']}）"
    render plain: "予約番号 #{reservation.id} 受付番号 #{reservation.entry_code} #{place}"
  end
end
