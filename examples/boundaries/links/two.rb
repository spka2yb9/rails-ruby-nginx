#region record
class BillingRecord < ApplicationRecord
  self.abstract_class = true
  connects_to database: {writing: :billing}
end

class Payment < BillingRecord; end
#endregion

#region cancel
class Reservation
  def cancel_and_refund!(actor:)
    transaction do             # 予約のデータベース
      Payment.transaction do   # 決済のデータベース
        change!(actor:, action: "cancelled")
        Payment.where(reservation_id: id, state: "paid")
               .update_all(state: "refund_pending")
      end
    end
  end
end
#endregion

#region joins
class Reservation
  has_many :payments
end

class Event
  has_many :payments, through: :reservations, disable_joins: true
end
#endregion
