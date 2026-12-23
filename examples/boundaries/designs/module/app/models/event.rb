class Event
  # イベントを中止し、全員に返金する。
  def call_off!(actor:)
    transaction do
      Billing.refund(reservations.confirmed.ids)
      reservations.confirmed.each { |r| r.change!(actor:, action: "cancelled") }
    end
  end
end
