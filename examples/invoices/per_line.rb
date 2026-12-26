# frozen_string_literal: true

# 行ごとに消費税額を計算してから足すコード。テストが失敗することを記録するために使う。
class Invoice
  def totals
    lines.group_by(&:tax_rate).to_h do |rate, same_rate|
      [rate, {amount: same_rate.sum(&:amount), tax: same_rate.sum { |line| line.amount * rate / (100 + rate) }}]
    end
  end
end
