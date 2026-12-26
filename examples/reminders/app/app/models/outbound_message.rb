class OutboundMessage < ApplicationRecord
  WAITS = [0, 1, 5, 30, 120].map(&:minutes).freeze

  belongs_to :reservation
  validates :state, inclusion: {in: %w[pending sent failed unknown]}

  def key = "outbound-message-#{id}"

  #region due
  def due?
    wait = WAITS[attempts]
    wait && updated_at <= wait.ago && reservation.event.starts_at.future? &&
      reservation.status == "confirmed" &&
      !MailStop.covers?(reservation.account.email, news: false)
  end
  #endregion

  def dispatch
    update!(state: "unknown", attempts: attempts + 1)
    settle(DeliveryService.post(self, key:))
  rescue Errno::ECONNREFUSED, Net::OpenTimeout
    update!(state: "pending")
  rescue Net::ReadTimeout, EOFError
    # 送信できたか分からないので、unknown のまま残す
  end

  def settle(response)
    case response.code
    when "200", "201"
      update!(state: "sent", provider_id: JSON.parse(response.body)["id"])
    when "404" then update!(state: "pending")
    when "422" then update!(state: "failed")
    end
  end
end
