class ParkingGuideJob < ApplicationJob
  #region perform
  def perform(reservation)
    return unless reservation.status == "confirmed"

    ParkingGuideMailer.guide(reservation).deliver_now
  end
  #endregion
end
