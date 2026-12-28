class WaitlistEntry < ApplicationRecord
  belongs_to :event
  belongs_to :account
  has_many :outbound_messages
  #region scopes
  scope :waiting, -> { where(state: "waiting") }
  scope :holding_seat, -> { where(state: "offered", offered_until: Time.current..) }
  scope :overdue, -> { where(state: "offered", offered_until: ...Time.current) }
  #endregion

  #region offer
  # イベントの行をロックした offer_free_seats! から呼び出す。
  def offer!
    limit = [2.days.from_now, event.closes_at].min
    update!(state: "offered", offered_until: limit)
    outbound_messages.create!(kind: "seat_offered")
  end
  #endregion

  #region accept
  # 予約できたら true を返す。期限を過ぎたか、中止されていれば何もしない。
  def accept!
    event.with_lock do
      reload
      next false unless state == "offered" && offered_until.future?
      next false unless event.open_for_changes?
      next pass_to_next if event.reservations.holding_seat.exists?(account:)

      update!(state: "accepted")
      ticket = event.reservations.create!(account:, name:, source: "waitlist")
      ticket.changes_log.create!(action: "booked", actor: account)
      ticket.outbound_messages.create!(kind: "confirmed")
      true
    end
  end

  # すでに予約がある人の案内を終え、次の人に案内する。
  def pass_to_next
    update!(state: "expired")
    event.offer_free_seats!
    false
  end
  #endregion
end
