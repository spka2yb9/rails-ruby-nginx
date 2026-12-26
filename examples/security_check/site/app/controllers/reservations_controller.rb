class ReservationsController < ApplicationController
  def show
    @reservation = @account.reservations.find(params[:id])
  end

  # 取り消してよいかを確認する画面
  def cancel
    @reservation = @account.reservations.find(params[:id])
  end
end
