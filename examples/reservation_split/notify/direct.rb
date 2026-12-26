# frozen_string_literal: true

# 予約を確定するトランザクションの中で、3つの処理を順番に呼び出す。
class Reservation
  #region confirm
  def confirm
    event.with_lock do
      reload
      next status == "confirmed" unless status == "held"

      taken = event.reservations.holding_seat.where.not(id:).count
      seat = held_until.future? || taken < event.capacity
      update!(status: seat ? "confirmed" : "cancelled", held_until: nil)
      next false unless seat

      changes_log.create!(action: "booked", actor_id: account_id)
      IssueReceipt.call(self)
      AddAttendance.call(self)
      SendConfirmation.call(self)
      true
    end
  end
  #endregion
end
