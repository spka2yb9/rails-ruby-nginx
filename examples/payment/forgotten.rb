# frozen_string_literal: true

#region charge
module Minato
  def self.charge(amount:, reference:, card:, key:)
    send_json("post", "/v1/payments", {amount:, reference:, card:})
  end
end
#endregion
