# frozen_string_literal: true

# 元の席を先にキャンセルしてから、新しい席の資料代を請求する。
class TransferBooking
  #region call
  def self.call(from:, event:, card:)
    account, name = from.account, from.name
    from.change!(actor: account, action: "cancelled")
    payment = Checkout.call(event:, account:, name:, card:)
    return if payment.state == "paid"

    BookingIntake.call(event: from.event, account:, name:, source: "web")
  end
  #endregion
end
