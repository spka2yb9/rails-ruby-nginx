require "rails_helper"

RSpec.describe "名簿の並び順" do
  #region order
  it "名前を変更しても予約番号の順に並べる" do
    event = Event.find(7)
    Reservation.find(1).update!(name: "青木 碧")
    expect(event.roster.pluck(:id)).to eq([1, 2])
  end
  #endregion
end
