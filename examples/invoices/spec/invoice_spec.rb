# frozen_string_literal: true

require_relative "../app"

#region spec
RSpec.describe Invoice do
  let(:hotel) { Customer.find(304) }

  # 金額は、経理の担当者が発行した請求書から写した。
  it "3月分が、発行した請求書と同じ金額になる" do
    expect(Invoice.issue!(hotel, Date.new(2027, 3)).totals).to eq(
      10 => {amount: 21_000, tax: 1_909}, 8 => {amount: 11_340, tax: 840}
    )
  end

  it "5月分が、発行した請求書と同じ金額になる" do
    expect(Invoice.issue!(hotel, Date.new(2027, 5)).totals).to eq(
      10 => {amount: 27_000, tax: 2_454}, 1 => {amount: 13_608, tax: 134}
    )
  end
end
#endregion

RSpec.configure do |config|
  config.around do |example|
    ActiveRecord::Base.transaction do
      example.run
      raise ActiveRecord::Rollback
    end
  end
end
