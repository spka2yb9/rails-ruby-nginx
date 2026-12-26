# frozen_string_literal: true

# 予約をコミットした後に、3つの処理を順番に呼び出す。
class Reservation
  #region after
  after_commit :share, if: -> { saved_change_to_status?(to: "confirmed") }

  def share
    IssueReceipt.call(self)
    AddAttendance.call(self)
    SendConfirmation.call(self)
  end
  #endregion

  def confirm
    event.with_lock do
      reload
      next status == "confirmed" unless status == "held"

      taken = event.reservations.holding_seat.where.not(id:).count
      seat = held_until.future? || taken < event.capacity
      update!(status: seat ? "confirmed" : "cancelled", held_until: nil)
      next false unless seat

      changes_log.create!(action: "booked", actor_id: account_id)
      true
    end
  end
end
