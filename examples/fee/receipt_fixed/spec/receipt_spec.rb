# frozen_string_literal: true

require_relative "../app/models/receipt"

RSpec.describe Receipt do
  it "早期申し込みだと分かる" do
    receipt = Receipt.new(yen: 1800, early: true, camera: false)
    expect(receipt.text).to eq "写真教室（早期申し込み） 1800円"
  end

  it "カメラのレンタルを含むと分かる" do
    receipt = Receipt.new(yen: 2500, early: false, camera: true)
    expect(receipt.text).to eq "写真教室（カメラのレンタルを含む） 2500円"
  end
end
