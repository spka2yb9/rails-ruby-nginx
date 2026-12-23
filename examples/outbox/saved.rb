# frozen_string_literal: true

#region intake
class BookingIntake
  def self.call(event:, account:, name:, source:)
    event.transaction do
      reservation = event.reserve!(account, name)
      reservation.outbound_messages.create!(kind: "confirmed")
      reservation
    end
  end
end
#endregion
