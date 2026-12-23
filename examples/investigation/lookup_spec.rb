require_relative "roster"

directory = ENV.fetch("LOOKUP") == "before" ? Roster : FixedRoster

RSpec.describe directory do
  it "文字列の2で伊藤さんを検索できる" do
    rows = [[2, "伊藤"]]
    expect(described_class.new.find_name(rows, "2")).to eq("伊藤")
  end
end
