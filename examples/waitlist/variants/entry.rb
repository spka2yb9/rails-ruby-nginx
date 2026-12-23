# イベントの行ではなく、待っている人の行をロックする。
class Event
  def with_lock = transaction { reload; yield }

  def offer_free_seats!
    transaction do
      waitlist_entries.overdue.lock.each { |e| e.update!(state: "expired") }
      seats = [seats_left, 0].max
      waitlist_entries.waiting.order(:id).limit(seats).lock.each(&:offer!)
    end
  end
end

class WaitlistEntry
  def accept!
    with_lock do
      next false unless state == "offered" && offered_until.future?

      update!(state: "accepted")
      ticket = event.reservations.create!(account:, name:, source: "waitlist")
      ticket.changes_log.create!(action: "booked", actor: account)
      ticket.outbound_messages.create!(kind: "confirmed")
      true
    end
  end
end
