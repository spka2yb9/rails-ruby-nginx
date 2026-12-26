require "rails_helper"

RSpec.describe "イベントの検索" do
  it "名前の一部で検索する" do
    %w[天体観測会 写真教室].each { Event.create!(name: it, starts_at: "2027-08-21 19:00") }
    get "/events", params: { q: "観測" }
    expect(response.parsed_body).to eq(%w[天体観測会])
  end
end
