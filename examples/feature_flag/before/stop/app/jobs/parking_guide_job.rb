class ParkingGuideJob < ApplicationJob
  #region perform
  def perform(reservation)
    return unless reservation.status == "confirmed"
    return unless Feature.enabled?(:car_visit, reservation.account)

    ParkingGuideMailer.guide(reservation).deliver_now
  end
  #endregion
end
