# frozen_string_literal: true

# 「決済のテスト」の節で直したコード。
module Minato
  class Unavailable < Error; end

  def self.send_json(verb, path, body = nil, key = nil)
    token = Rails.application.credentials.minato_api_key
    headers = {Authorization: "Bearer #{token}", "Idempotency-Key": key}
    response = Call.json(port, verb, path, body, **headers)
    #region errors
    raise Unavailable, response.code if response.is_a?(Net::HTTPServerError)
    raise Error, response.code unless response.is_a?(Net::HTTPSuccess)
    #endregion

    JSON.parse(response.body)
  end
  private_class_method :send_json
end

#region charge
class Payment
  def charge(card, key: idempotency_key)
    apply(Minato.charge(amount:, reference:, card:, key:))
  rescue Timeout::Error, EOFError, SystemCallError, SocketError,
         OpenSSL::SSL::SSLError, Minato::Unavailable
    Payment.where(id:, state: "processing").update_all(state: "unknown")
    reload
  end
end
#endregion
