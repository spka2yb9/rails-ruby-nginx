class Reservation < ApplicationRecord
  scope :holding_seat, lambda {
    confirmed.or(where(status: "held", held_until: Time.current..))
  }

  #region cancel
  # 予約をキャンセルし、空いた席を次の人に案内する。
  def cancel!(actor:)
    event.with_lock do
      change!(actor:, action: "cancelled")
      event.offer_free_seats!
    end
  end
  #endregion

  #region confirm
  # 予約を確定できたら true を返す。すでに確定していれば何もしない。
  def confirm
    event.with_lock do
      reload
      next status == "confirmed" unless status == "held"

      taken = event.seats_taken(except: id)
      seat = held_until.future? || taken < event.capacity
      update!(status: seat ? "confirmed" : "cancelled", held_until: nil)
      next false unless seat

      changes_log.create!(action: "booked", actor_id: account_id)
      outbound_messages.create!(kind: "confirmed")
      true
    end
  end
  #endregion
end
