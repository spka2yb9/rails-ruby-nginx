# 主催者の画面に表示する、受け取った合計と返金する合計
class PaymentSummary
  def self.of(event)
    payments = Payment.where(reservation: event.reservations)
    refunds = payments.where(state: %w[refund_pending refunded])
    {received: payments.sum(:amount), refund: refunds.sum(:amount)}
  end
end
