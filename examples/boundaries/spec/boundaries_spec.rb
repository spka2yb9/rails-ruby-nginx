# frozen_string_literal: true

RSpec.describe "モジュールの境界" do
  #region boundary
  it "paymentsテーブルを、Billingの外から参照しない" do
    files = Dir["app/**/*.rb"] - Dir["app/*/billing{.rb,/**/*.rb}"]
    found = files.sort.flat_map do |file|
      File.readlines(file).each_with_index.filter_map do |line, i|
        "#{file}:#{i + 1}: #{line.strip}" if line.match?(/\b(payments|Payment)\b/)
      end
    end
    expect(found).to eq([])
  end
  #endregion
end
