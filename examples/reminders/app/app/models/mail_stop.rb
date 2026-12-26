class MailStop < ApplicationRecord
  # 宛先が存在しない場合と、迷惑メールとして報告された場合は、どのメールも送信しない。
  def self.covers?(email, news:)
    reasons = where(email:).pluck(:reason)
    reasons.intersect?(%w[bounced complained]) || (news && reasons.include?("unsubscribed"))
  end
end
