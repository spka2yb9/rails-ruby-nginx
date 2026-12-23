# frozen_string_literal: true

#region stub
class StubMinato
  def initialize = @charges = {}

  def charge(amount:, reference:, card:, key:)
    status = card == "card_ok" ? "paid" : "failed"
    @charges[key] ||= {"id" => "pay_#{@charges.size + 1}", "status" => status,
                       "reference" => reference, "amount" => amount}
  end

  def find(reference)
    @charges.values.reverse.find { |charge| charge["reference"] == reference }
  end
end
#endregion
