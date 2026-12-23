# frozen_string_literal: true

#region hold
class Event
  def hold!(account, name)
    with_lock do
      raise Reservation::Closed unless open_for_changes?
      taken = reservations.holding_seat
      full = taken.count >= capacity
      raise Reservation::Conflict if full || taken.exists?(account:)

      reservations.create!(account:, name:, status: "held",
                           held_until: 15.minutes.from_now)
    end
  end
end

class Reservation
  has_many :payments
  scope :holding_seat, lambda {
    confirmed.or(where(status: "held", held_until: Time.current..))
  }
end
#endregion

#region confirm
class Reservation
  # 予約を確定できたら true を返す。すでに確定していれば何もしない。
  def confirm
    event.with_lock do
      reload
      next status == "confirmed" unless status == "held"

      taken = event.reservations.holding_seat.where.not(id:).count
      seat = held_until.future? || taken < event.capacity
      update!(status: seat ? "confirmed" : "cancelled", held_until: nil)
      next false unless seat

      changes_log.create!(action: "booked", actor_id: account_id)
      outbound_messages.create!(kind: "confirmed")
      true
    end
  end
end
#endregion

#region checkout
class Checkout
  FEE = 500

  def self.call(event:, account:, name:, card:)
    payment = ActiveRecord::Base.transaction do
      event.hold!(account, name)
           .payments.create!(amount: FEE, idempotency_key: SecureRandom.uuid)
    end
    payment.charge(card)
    payment
  end
end
#endregion

# 仮予約を使わない2つの順番。どちらも第36章までに作成した reserve! を使う。
class ChargeFirst
  #region charge_first
  def self.call(event:, account:, name:, card:)
    key = SecureRandom.uuid
    paid = Minato.charge(amount: 500, reference: name, card:, key:)
    event.reserve!(account, name) if paid["status"] == "paid"
  end
  #endregion
end

class ReserveFirst
  #region reserve_first
  def self.call(event:, account:, name:, card:)
    event.reserve!(account, name)
    Minato.charge(amount: 500, reference: name, card:, key: SecureRandom.uuid)
  end
  #endregion
end
