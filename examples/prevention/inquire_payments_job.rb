# frozen_string_literal: true

#region job
class InquirePaymentsJob < ApplicationJob
  def perform
    Payment.where(state: %w[processing unknown]).find_each do |payment|
      Rails.error.handle(context: {payment_id: payment.id}) { payment.inquire }
    end
  end
end
#endregion
