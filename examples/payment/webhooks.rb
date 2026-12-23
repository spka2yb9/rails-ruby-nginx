# frozen_string_literal: true

module Webhooks; end

#region signature
module Webhooks::MinatoSignature
  private

  def verify
    head :unauthorized unless signed? && recent?
  end

  def signed?
    names = %w[webhook-id webhook-timestamp webhook-signature]
    id, time, sent = names.map { |name| request.headers[name] }
    secret = Rails.application.credentials.minato_webhook_secret
    key = Base64.decode64(secret.delete_prefix("whsec_"))
    content = "#{id}.#{time}.#{request.raw_post}"
    expected = "v1,#{OpenSSL::HMAC.base64digest("SHA256", key, content)}"
    sent.to_s.split.any? do |signature|
      ActiveSupport::SecurityUtils.secure_compare(signature, expected)
    end
  end

  def recent?
    (Time.now.to_i - request.headers["webhook-timestamp"].to_i).abs <= 5.minutes
  end
end
#endregion

class PaymentEvent < ApplicationRecord
end

# 修正前のコントローラー。checks で、検証する項目を減らす。
class Webhooks::DraftController < ActionController::API
  include Webhooks::MinatoSignature
  class_attribute :checks, default: "both"
  before_action :verify

  #region overwrite
  def create
    theirs = JSON.parse(request.raw_post)["data"]
    payment = Payment.find(theirs["reference"].delete_prefix("payment-"))
    payment.update!(state: theirs["status"])
    case payment.state
    when "paid"
      payment.reservation.update!(status: "confirmed")
      ReservationMailer.confirmed(payment.reservation).deliver_later
    when "refunded"
      payment.reservation.update!(status: "cancelled")
    end
    head :ok
  end
  #endregion

  private

  def signed? = checks == "none" || super
  def recent? = checks != "both" || super
end

#region receive
class Webhooks::MinatoController < ActionController::API
  include Webhooks::MinatoSignature
  before_action :verify

  def create
    notice = JSON.parse(request.raw_post)
    reference = notice["data"]["reference"]
    id = request.headers["webhook-id"]
    PaymentEvent.create_or_find_by!(provider_event_id: id) do |event|
      event.reference, event.kind = reference, notice["type"]
      event.received_at = Time.current
    end
    SyncPaymentJob.perform_later(reference)
    head :ok
  end
end
#endregion

#region sync
class SyncPaymentJob < ApplicationJob
  def perform(reference)
    Payment.find(reference.delete_prefix("payment-")).inquire
  end
end
#endregion
