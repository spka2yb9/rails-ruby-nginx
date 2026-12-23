# frozen_string_literal: true

# 完了画面の修正。地図を用意できなくても、予約番号は表示する。
class ReservationsController
  #region show
  def show
    @reservation = @account.reservations.find(params[:id])
    @map = Rails.error.handle { VenueMap.data_url(@reservation.event) }
  end
  #endregion
end
