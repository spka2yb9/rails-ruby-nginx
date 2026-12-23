# frozen_string_literal: true

# 予約先のイベントを変更する2つのメソッド。イベントの行をロックする順番だけが違う。
class Reservation
  #region given
  def move_to!(event)
    transaction do
      Event.lock.find(event_id)
      to = Event.lock.find(event.id)
      raise Conflict if to.reservations.confirmed.count >= to.capacity
      update!(event: to)
    end
  end
  #endregion

  #region sorted
  def move_in_order!(event)
    transaction do
      locked = Event.where(id: [event_id, event.id]).order(:id).lock.to_a
      to = locked.find { |e| e.id == event.id }
      raise Conflict if to.reservations.confirmed.count >= to.capacity
      update!(event: to)
    end
  end
  #endregion
end

# 予約を追加すると、イベントの行に保存した件数も更新されるモデル。
#region counter
class CountedReservation < ActiveRecord::Base
  self.table_name = "reservations"
  belongs_to :event, counter_cache: :booked_count
end
#endregion

class Event
  def count_after!(account, name)
    CountedReservation.create!(event: self, account_id: account.id, name:)
  end

  #region first
  def lock_first!(account, name)
    with_lock do
      raise Reservation::Conflict if booked_count >= capacity
      CountedReservation.create!(event: self, account_id: account.id, name:)
    end
  end
  #endregion
end

#region retrying
module Retrying
  def self.call(limit: 3)
    tries = 0
    begin
      tries += 1
      yield
    rescue ActiveRecord::Deadlocked
      raise if tries == limit
      sleep(rand * 0.05 * 2**tries)
      retry
    end
  end
end
#endregion
