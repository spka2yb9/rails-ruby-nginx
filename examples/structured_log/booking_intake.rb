# frozen_string_literal: true

# 第47章で1つにまとめた受付処理に、結果の記録を加えたもの。
#region intake
class BookingIntake
  def self.call(event:, account:, name:, source:)
    ticket = event.with_lock { new(event, account, name, source).book! }
    Rails.event.notify("reservation.created", event_id: event.id, source:)
    ticket
  rescue Reservation::Closed, Reservation::Conflict => e
    Rails.event.notify(
      "reservation.refused",
      event_id: event.id, source:, reason: e.message
    )
    raise
  end
  #endregion

  def initialize(event, account, name, source)
    @event, @account, @name, @source = event, account, name, source
  end

  def book!
    raise Reservation::Closed, "closed" unless @event.open_for_changes?
    confirmed = @event.reservations.confirmed
    raise Reservation::Conflict, "already_booked" if confirmed.exists?(account: @account)
    raise Reservation::Conflict, "full" if confirmed.count >= @event.capacity
    @event.reservations.create!(account: @account, name: @name, source: @source)
  end
end
