class ReservationsController < ApplicationController
  def create
    reservation = Event.find(params[:event_id]).reservations.create!(name: params[:name])
    Recording.wait("request")
    redirect_to "/reservations/#{reservation.id}", status: :see_other
  end

  def show
    render plain: "予約番号 #{params[:id]} #{Reservation.find(params[:id]).name}"
  end
end
