class Event < ActiveRecord::Base
  #region reserve
  def reserve!(account, name)
    with_lock do
      raise Reservation::Closed, "closed" unless open_for_changes?
      confirmed = reservations.confirmed
      raise Reservation::Conflict, "already_booked" if confirmed.exists?(account:)
      raise Reservation::Conflict, "full" if confirmed.count >= capacity

      ticket = reservations.create!(account:, name:)
      ticket.changes_log.create!(action: "booked", actor: account)
      ticket
    end
  end
  #endregion
end
