#region class
class ConfirmationJob
  include Sidekiq::Job
  sidekiq_options queue: "mailers", retry: 5

  def perform(reservation_id)
    reservation = Reservation.find(reservation_id)
    return unless reservation.status == "confirmed"

    ReservationMailer.confirmed(reservation).deliver_now
  end
end
#endregion
