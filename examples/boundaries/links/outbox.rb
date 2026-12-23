#region cancel
class RefundRequest < ApplicationRecord; end

class Reservation
  def cancel_and_refund!(actor:)
    transaction do
      change!(actor:, action: "cancelled")
      RefundRequest.create!(reservation_id: id)
    end
  end
end
#endregion

#region job
class SendRefundRequestsJob < ApplicationJob
  def perform
    RefundRequest.where(sent_at: nil).find_each do |request|
      Billing.refund([request.reservation_id])
      request.update!(sent_at: Time.current)
    end
  end
end
#endregion
