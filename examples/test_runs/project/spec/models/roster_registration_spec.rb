RSpec.describe RosterRegistration, type: :model do
  #region spec
  it "名簿の2人を登録する" do
    event = create(:event)
    guests = create_list(:account, 2)

    RosterRegistration.call(event, guests.map { |g| [g.email, "参加者"] })

    expect(Reservation.count).to eq(2)
  end
  #endregion
end
