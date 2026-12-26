# frozen_string_literal: true

#region tax
class Invoice
  # 1つ分の消費税額に、数を掛ける。
  def tax
    lines.sum do |line|
      line.unit_price * line.tax_rate / (100 + line.tax_rate) * line.quantity
    end
  end
end
#endregion
