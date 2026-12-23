#region cancel
class Reservation
  def cancel_and_refund!(actor:)
    change!(actor:, action: "cancelled")
    Billing.refund([id])
  end
end
#endregion
