# frozen_string_literal: true

#region vacant
def vacant(events)
  events.where(<<~SQL)
    (SELECT COUNT(*) FROM reservations
     WHERE reservations.event_id = events.id
       AND reservations.status = 'confirmed'
    ) < events.capacity
  SQL
end
#endregion
