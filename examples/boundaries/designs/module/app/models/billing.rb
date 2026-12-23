# 決済の処理。ほかのコードは、このモジュールのメソッドだけを呼び出す。
module Billing
  def self.refund(reservation_ids)
    paid = Payment.where(reservation_id: reservation_ids, state: "paid")
    paid.update_all(state: "refund_pending")
  end

  def self.summary(reservation_ids)
    payments = Payment.where(reservation_id: reservation_ids)
    refunds = payments.where(state: %w[refund_pending refunded])
    {received: payments.sum(:amount), refund: refunds.sum(:amount)}
  end

  private_constant :Payment
end
