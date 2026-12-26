# frozen_string_literal: true

class MonthlyPayment < ApplicationRecord
  belongs_to :subscription
end

class Subscription < ApplicationRecord
  has_many :monthly_payments
end

#region extend
class Subscription
  # 支払いの通知が届くたびに、期限を1か月延ばす
  def extend!
    update!(paid_until: paid_until + 1.month)
  end
end
#endregion

#region pay
class Subscription
  # month は何月分の支払いか。その月の1日の日付を渡す
  def pay!(month, amount:, provider_id:)
    with_lock do
      next if monthly_payments.exists?(month:)

      monthly_payments.create!(month:, amount:, provider_id:)
      update!(paid_until: [paid_until, month.next_month.in_time_zone].max)
    end
  end
end
#endregion

#region usable
class Subscription
  GRACE = 7.days

  # 会員限定の観測会に申し込めるか
  def usable?(now = Time.current)
    return false if provider_id.nil? # ミナト決済にまだ契約がない

    now < (cancelled_at ? paid_until : paid_until + GRACE)
  end
end
#endregion

# 猶予を決めなかった場合。支払い済みの期間だけ使え、解約するとすぐに使えなくなる。
class StrictSubscription < Subscription
  def usable?(now = Time.current) = cancelled_at.nil? && now < paid_until
end
