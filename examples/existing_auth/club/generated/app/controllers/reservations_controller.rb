class ReservationsController < ApplicationController
  def index
    render html: "予約の一覧", layout: true
  end

  def show
    render plain: Current.user.reservations.find(params[:id]).name
  end
end
