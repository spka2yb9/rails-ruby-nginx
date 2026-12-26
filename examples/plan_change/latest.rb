# frozen_string_literal: true

#region latest
class Reservation
  scope :latest_of, ->(event_id) { where(event_id:).order(created_at: :desc).limit(20) }
end
#endregion

#region hint
class Reservation
  scope :without_date_index, -> {
    optimizer_hints("NO_INDEX(reservations index_reservations_on_created_at)")
  }
end
#endregion
