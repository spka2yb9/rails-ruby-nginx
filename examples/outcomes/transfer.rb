# frozen_string_literal: true

class Event
  def full? = reservations.confirmed.count >= capacity
end

# 予約を別のイベントに振り替える。満席だったときの伝え方だけが違う。
module Transfer
  class << self
    #region false
    def with_false(ticket, event)
      Reservation.transaction do
        ticket.update!(status: "cancelled")
        return false if event.full?

        event.reservations.create!(
          account: ticket.account,
          name: ticket.name
        )
      end
    end
    #endregion

    #region rollback
    def with_rollback(ticket, event)
      Reservation.transaction do
        ticket.update!(status: "cancelled")
        raise ActiveRecord::Rollback if event.full?

        event.reservations.create!(
          account: ticket.account,
          name: ticket.name
        )
      end
    end
    #endregion

    #region error
    def with_error(ticket, event)
      Reservation.transaction do
        ticket.update!(status: "cancelled")
        raise Reservation::Conflict if event.full?

        event.reservations.create!(
          account: ticket.account,
          name: ticket.name
        )
      end
    end
    #endregion

    #region first
    def check_first(ticket, event)
      Reservation.transaction do
        raise Reservation::Conflict if event.full?

        ticket.update!(status: "cancelled")
        event.reservations.create!(
          account: ticket.account,
          name: ticket.name
        )
      end
    end
    #endregion
  end
end

# 戻り値を見て、画面に出す文を決める。
class Screen
  def self.message(ticket, event)
    if yield(ticket, event)
      "写真教室に振り替えました"
    else
      "振り替えできませんでした"
    end
  rescue Reservation::Conflict
    "写真教室は満席です"
  end
end
