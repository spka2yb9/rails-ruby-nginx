module Billing
  class RefundPaymentsJob < ApplicationJob
    def perform
      Payment.where(state: "refund_pending").find_each do |payment|
        key = "refund-#{payment.id}"
        Minato.refund(payment.provider_id, key:)
        payment.update!(state: "refunded")
      end
    end
  end
end
