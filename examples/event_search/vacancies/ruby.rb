# frozen_string_literal: true

#region vacant
def vacant(events)
  events
    .includes(:confirmed_reservations)
    .select do |event|
      booked = event.confirmed_reservations.size
      booked < event.capacity
    end
end
#endregion
