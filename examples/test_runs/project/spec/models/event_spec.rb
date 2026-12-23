RSpec.describe Event, type: :model do
  #region spec
  it "締め切りの前なら変更できる" do
    event = create(:event, closes_at: Time.current.change(hour: 18))

    expect(event).to be_open_for_changes
  end
  #endregion
end
