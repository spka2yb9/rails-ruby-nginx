class Event < ApplicationRecord
  #region seats
  def seats_left
    capacity - reservations.holding_seat.count
  end
  #endregion

  #region hold
  def hold!(account, name)
    with_lock do
      raise Reservation::Closed, "closed" unless open_for_changes?
      taken = reservations.holding_seat
      raise Reservation::Conflict, "already_booked" if taken.exists?(account:)
      raise Reservation::Conflict, "full" if taken.count >= capacity

      reservations.create!(account:, name:, status: "held",
                           held_until: 15.minutes.from_now)
    end
  end
  #endregion
end
