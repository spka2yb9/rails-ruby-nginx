# frozen_string_literal: true

#region vacant
def vacant(events)
  events
    .left_joins(:confirmed_reservations)
    .group(:id)
    .having("COUNT(reservations.id) < capacity")
end
#endregion
