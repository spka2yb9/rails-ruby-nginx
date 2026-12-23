# frozen_string_literal: true

#region intake
class BookingIntake
  def self.call(event:, account:, name:, source:)
    reservation = event.reserve!(account, name)
    ConfirmationJob.perform_later(reservation.id)
    reservation
  end
end
#endregion
ApplicationJob.enqueue_after_transaction_commit = false
