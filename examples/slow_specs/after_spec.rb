require "rails_helper"

#region spec
RSpec.describe Roster do
  let(:event) { create(:event) }

  it "51件目は、2ページ目に表示する" do
    create_list(:reservation, 51, event:)
    expect(Roster.new(event, page: 2).rows.size).to eq(1)
  end

  it "見出しに、イベントの番号を表示する" do
    expect(Roster.new(event).heading).to start_with("#{event.id}番")
  end

  it "取り消した予約は、表示しない" do
    create(:reservation, event:, name: "伊藤", status: "cancelled")
    expect(Roster.new(event).rows).not_to include("伊藤")
  end

  it "予約した順番に表示する" do
    %w[青木 伊藤].each { |name| create(:reservation, event:, name:) }
    expect(Roster.new(event).rows).to eq(%w[青木 伊藤])
  end
end
#endregion
