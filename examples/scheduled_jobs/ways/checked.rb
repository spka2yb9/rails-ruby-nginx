#region job
class ReminderJob < ApplicationJob
  def self.schedule(reservation)
    remind_at = reservation.event.starts_at.yesterday.change(hour: 19)
    set(wait_until: remind_at).perform_later(reservation.id)
  end

  def perform(reservation_id)
    reservation = Reservation.find(reservation_id)
    return unless reservation.status == "confirmed"

    starts_at = reservation.event.starts_at
    return if starts_at.past?
    return self.class.schedule(reservation) if starts_at.to_date > Date.tomorrow

    ReservationMailer.reminder(reservation).deliver_now
  end
end
#endregion
