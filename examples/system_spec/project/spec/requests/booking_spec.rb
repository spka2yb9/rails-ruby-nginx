require "rails_helper"

#region spec
RSpec.describe "イベントへの申し込み", type: :request do
  it "申し込むと、予約が保存される" do
    event = create(:event)
    post "/login", params: {email: create(:account).email}
    post "/events/#{event.id}/reservations", params: {name: "伊藤"}

    expect(event.reservations.pluck(:name)).to eq(["伊藤"])
  end
end
#endregion
