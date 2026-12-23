# 返事の期限を、案内してから1日にする。
class WaitlistEntry
  def offer!
    limit = [1.day.from_now, event.closes_at].min
    update!(state: "offered", offered_until: limit)
    outbound_messages.create!(kind: "seat_offered")
  end
end
