# frozen_string_literal: true

# 領収書と来場の記録に加えて、席の予約も、イベントの行をロックせずに1件ずつ保存する。
require_relative "seats"
#region reserve
class Reservation
  def self.reserve!(event:, account:, name:)
    taken = event.reservations.holding_seat.count
    raise Conflict, "full" if taken >= event.capacity

    event.reservations.create!(account:, name:)
  end
end
#endregion

module Desk
  module_function

  def book(event, account, name) = Reservation.reserve!(event:, account:, name:)
end
