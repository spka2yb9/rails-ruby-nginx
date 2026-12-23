# frozen_string_literal: true

#region client
module Minato
  class Error < StandardError; end

  class << self
    attr_accessor :port

    def charge(amount:, reference:, card:, key:)
      send_json("post", "/v1/payments", {amount:, reference:, card:}, key)
    end

    def refund(id, key:)
      send_json("post", "/v1/payments/#{id}/refunds", {}, key)
    end

    def list(query)
      send_json("get", "/v1/payments?#{query.to_query}")["payments"]
    end

    def find(reference) = list(reference:).last

    private

    def send_json(verb, path, body = nil, key = nil)
      token = Rails.application.credentials.minato_api_key
      headers = {Authorization: "Bearer #{token}", "Idempotency-Key": key}
      response = Call.json(port, verb, path, body, **headers)
      raise Error, response.code unless response.is_a?(Net::HTTPSuccess)

      JSON.parse(response.body)
    end
  end
end
#endregion
