#region controller
class ReservationsController < ApplicationController
  before_action :authenticate_user!

  def show
    @reservation = current_user.reservations.find(params[:id])
  end
  #endregion

  def index
    render html: "予約の一覧", layout: true
  end
end
