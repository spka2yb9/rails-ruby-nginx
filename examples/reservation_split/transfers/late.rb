# frozen_string_literal: true

# 新しい席の資料代を請求できてから、元の席をキャンセルする。
class TransferBooking
  #region call
  def self.call(from:, event:, card:)
    account, name = from.account, from.name
    payment = Checkout.call(event:, account:, name:, card:)
    return unless payment.state == "paid"

    from.change!(actor: account, action: "cancelled")
    payment.reservation.outbound_messages.create!(kind: "transferred")
  end
  #endregion
end
