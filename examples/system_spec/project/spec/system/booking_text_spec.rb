require "rails_helper"

#region spec
RSpec.describe "イベントへの申し込み", type: :system do
  it "申し込むと、予約が保存される" do
    event = create(:event)
    sign_in create(:account)
    visit "/events/#{event.id}"
    fill_in "名前", with: "伊藤"
    click_button "申し込む"

    expect(page).to have_text("受け付けました")
    expect(event.reservations.pluck(:name)).to eq(["伊藤"])
  end
end
#endregion
