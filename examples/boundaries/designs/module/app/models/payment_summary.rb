# 主催者の画面に表示する、受け取った合計と返金する合計
class PaymentSummary
  def self.of(event) = Billing.summary(event.reservation_ids)
end
