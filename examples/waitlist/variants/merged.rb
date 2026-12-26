# 第99章でマージしたコード。席が埋まっているときだけ申し込みを断り、承諾したときに予約の有無を調べない。
class Event
  def check_seat_for!(account)
    raise Reservation::Conflict, "already_booked" if reservations.holding_seat.exists?(account:)
    raise Reservation::Conflict, "full" if seats_taken >= capacity
  end

  def bookable_seats = seats_left
end

class WaitlistEntry
  def accept!
    event.with_lock do
      reload
      next false unless state == "offered" && offered_until.future?

      update!(state: "accepted")
      ticket = event.reservations.create!(account:, name:, source: "waitlist")
      ticket.changes_log.create!(action: "booked", actor: account)
      ticket.outbound_messages.create!(kind: "confirmed")
      true
    end
  end
end
