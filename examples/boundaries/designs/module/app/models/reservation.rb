class Reservation
  def cancel_and_refund!(actor:)
    transaction do
      Billing.refund([id])
      change!(actor:, action: "cancelled")
    end
  end
end
