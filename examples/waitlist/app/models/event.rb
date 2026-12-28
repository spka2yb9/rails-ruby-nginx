class Event < ApplicationRecord
  has_many :waitlist_entries

  #region seats
  # 予約、期限内の仮予約、期限内の案内の合計
  def seats_taken(except: nil)
    reservations.holding_seat.where.not(id: except).count +
      waitlist_entries.holding_seat.count
  end

  def seats_left
    capacity - seats_taken
  end
  #endregion

  #region check
  # 新しい申し込みを受け付けられないときは、理由を例外で伝える。
  def check_seat_for!(account)
    booked = reservations.holding_seat.exists?(account:)
    offered = waitlist_entries.holding_seat.exists?(account:)
    raise Reservation::Conflict, "already_booked" if booked
    raise Reservation::Conflict, "offered" if offered
    raise Reservation::Conflict, "waiting" if waitlist_entries.waiting.exists?
    raise Reservation::Conflict, "full" if seats_taken >= capacity
  end

  # 募集ページに表示する残席数。待っている人がいれば、空席があっても0にする。
  def bookable_seats
    waitlist_entries.waiting.exists? ? 0 : seats_left
  end
  #endregion

  #region hold
  def hold!(account, name)
    with_lock do
      raise Reservation::Closed, "closed" unless open_for_changes?
      check_seat_for!(account)

      reservations.create!(account:, name:, status: "held",
                           held_until: 15.minutes.from_now)
    end
  end
  #endregion

  #region join
  def join_waitlist!(account, name)
    with_lock do
      open = waitlist_enabled? && open_for_changes?
      booked = reservations.holding_seat.exists?(account:)
      raise Reservation::Closed, "closed" unless open
      raise Reservation::Conflict, "already_booked" if booked

      waitlist_entries.create!(account:, name:)
      offer_free_seats!
    end
  end
  #endregion

  #region offer
  # 期限を過ぎた案内を終え、空いた席の数だけ、先に登録した人から案内する。
  def offer_free_seats!
    with_lock do
      waitlist_entries.overdue.update_all(state: "expired")
      next unless waitlist_enabled? && open_for_changes? && !paused?

      seats = [seats_left, 0].max
      waitlist_entries.waiting.order(:id).limit(seats).each(&:offer!)
    end
  end
  #endregion
end
