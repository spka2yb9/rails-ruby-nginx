#region intake
class BookingIntake
  def self.call(event:, account:, name:, source:)
    event.with_lock do
      raise Reservation::Closed, "closed" unless event.open_for_changes?
      confirmed = event.reservations.confirmed
      raise Reservation::Conflict, "already_booked" if confirmed.exists?(account:)
      raise Reservation::Conflict, "full" if confirmed.count >= event.capacity

      ticket = event.reservations.create!(account:, name:, source:)
      actor = %w[host csv].include?(source) ? event.organizer : account
      ticket.changes_log.create!(action: "booked", actor:)
      ticket
    end
  end
end
#endregion
