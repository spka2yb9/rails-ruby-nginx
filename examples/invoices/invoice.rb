# frozen_string_literal: true

#region totals
class Invoice < ApplicationRecord
  belongs_to :customer
  has_many :lines, class_name: "InvoiceLine"

  # 税率ごとの合計額と消費税額。1円未満は、税率ごとに1回だけ切り捨てる。
  def totals
    lines.group_by(&:tax_rate).to_h do |rate, same_rate|
      amount = same_rate.sum(&:amount)
      [rate, {amount:, tax: amount * rate / (100 + rate)}]
    end
  end
end

class InvoiceLine < ApplicationRecord
  belongs_to :invoice
  def amount = unit_price * quantity
end
#endregion

#region issue
class Invoice
  ISSUER = "星空予約 T1234567890123"

  def self.issue!(customer, month, version: 1)
    usages = customer.usages.where(used_on: month.all_month).order(:used_on, :id)
    create!(
      customer:, month:, version:, customer_name: customer.name,
      issuer: ISSUER, issued_on: Date.current,
      lines: usages.map { |usage| InvoiceLine.copy(usage) }
    )
  end

  def number = "#{month.year}-#{month.month}-#{customer_id}-#{version}"
  def readonly? = persisted?
end

class InvoiceLine
  # 観測会を開いた日の料金と税率を写した行を作る。
  def self.copy(usage)
    price = Price.on(usage.item, usage.used_on)
    new(
      used_on: usage.used_on, item: usage.item, quantity: usage.quantity,
      unit_price: price.unit_price, tax_rate: price.tax_rate, reduced: price.reduced
    )
  end

  def readonly? = persisted?
end
#endregion
