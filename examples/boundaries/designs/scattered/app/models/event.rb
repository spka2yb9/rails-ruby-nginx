class Event
  # イベントを中止し、全員に返金する。
  def call_off!(actor:)
    transaction do
      paid = Payment.where(reservation: reservations, state: "paid")
      paid.update_all(state: "refund_pending")
      reservations.confirmed.each { |r| r.change!(actor:, action: "cancelled") }
    end
  end
end
