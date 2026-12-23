class BookingIntake
  #region call
  def self.call(event:, account:, name:, source:)
    event.with_lock do
      raise Reservation::Closed, "paused" if event.paused?
      raise Reservation::Closed, "closed" unless event.open_for_changes?
      taken = event.reservations.holding_seat
      raise Reservation::Conflict, "already_booked" if taken.exists?(account:)
      raise Reservation::Conflict, "full" if taken.count >= event.capacity

      ticket = event.reservations.create!(account:, name:, source:)
      actor = %w[host csv].include?(source) ? event.organizer : account
      ticket.changes_log.create!(action: "booked", actor:)
      ticket.outbound_messages.create!(kind: "confirmed")
      ticket
    end
  end
  #endregion
end
