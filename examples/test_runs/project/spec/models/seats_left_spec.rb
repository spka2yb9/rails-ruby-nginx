#region spec
RSpec.describe "残席数", type: :model do
  before(:context) do
    @event = create(:event, capacity: 5)
    create_list(:reservation, 3, event: @event)
  end

  it "定員から予約数を引く" do
    expect(@event.seats_left).to eq(2)
  end

  it "キャンセルされた予約を数えない" do
    @event.reservations.first.update!(status: "cancelled")

    expect(@event.seats_left).to eq(3)
  end
end
#endregion
