#region mail
remind_at = reservation.event.starts_at.yesterday.change(hour: 19)
ReservationMailer.reminder(reservation).deliver_later(wait_until: remind_at)
#endregion
