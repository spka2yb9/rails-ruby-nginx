# frozen_string_literal: true

# 架空のメール配信サービス。HTTPでリクエストを受け付け、Idempotency-Key が同じリクエストは1回として扱う。
class FakeDelivery
  attr_reader :sent

  def initialize = reset
  def reset = (@sent, @keys = [], {})

  def call(env)
    request = Rack::Request.new(env)
    key = env["HTTP_IDEMPOTENCY_KEY"]
    return found(@keys[request.params["key"]]) if request.get?
    return found(@keys[key], 201) if key && @keys[key]
    mail = JSON.parse(request.body.read)
    return answer(422, error: "unknown_recipient") if mail["to"].end_with?(".invalid")
    @sent << mail
    id = "msg_#{@sent.size}"
    @keys[key] = id if key
    found(id, 201)
  end

  private

  def found(id, status = 200) = id ? answer(status, id:) : answer(404, error: "not_found")
  def answer(status, **body) = [status, {"content-type" => "application/json"}, [JSON.generate(body)]]
end

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end

class OutboundMessage < ApplicationRecord
  belongs_to :reservation
end

module DeliveryService
  class << self
    attr_accessor :port

    #region service
    def post(message, key:)
      mail = ReservationMailer.confirmed(message.reservation)
      body = {to: mail.to.first, subject: mail.subject, text: mail.text_part.decoded}
      Call.json(port, "post", "/v1/messages", body, "Idempotency-Key": key)
    end

    def find(key:) = Call.json(port, "get", "/v1/messages?key=#{key}")
    #endregion
  end
end

#region message
class OutboundMessage
  def key = "outbound-message-#{id}"

  def dispatch
    update!(state: "unknown", attempts: attempts + 1)
    settle(DeliveryService.post(self, key:))
  rescue Errno::ECONNREFUSED, Net::OpenTimeout
    update!(state: "pending")
  rescue Net::ReadTimeout, EOFError
    # 送信できたか分からないので、unknown のまま残す
  end

  def inquire = settle(DeliveryService.find(key:))

  def settle(response)
    case response.code
    when "200", "201"
      update!(state: "sent", provider_id: JSON.parse(response.body)["id"])
    when "404" then update!(state: "pending")
    when "422" then update!(state: "failed")
    end
  end
end
#endregion
