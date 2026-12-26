#region spec
require "rails_helper"
require "axe-rspec"

RSpec.describe "申し込みの画面", type: :system do
  it "WCAGのAとAAの問題が見つからない" do
    sign_in create(:account)
    visit "/events/#{create(:event).id}"

    expect(page).to be_axe_clean.according_to(:wcag2a, :wcag2aa)
  end
end
#endregion
