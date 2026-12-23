class Reservation
  has_many :payments

  def cancel_and_refund!(actor:)
    transaction do
      payments.where(state: "paid").update_all(state: "refund_pending")
      change!(actor:, action: "cancelled")
    end
  end
end
