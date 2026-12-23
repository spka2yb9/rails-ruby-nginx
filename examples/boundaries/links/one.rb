class Payment < ApplicationRecord; end

#region cancel
class Reservation
  def cancel_and_refund!(actor:)
    transaction do
      change!(actor:, action: "cancelled")
      Payment.where(reservation_id: id, state: "paid")
             .update_all(state: "refund_pending")
    end
  end
end
#endregion
