require "rails_helper"

RSpec.describe Event do
  let(:event) { Event.find(7) }

  it "18時ちょうどの変更を受け付けない" do
    expect(event.open_for_changes?(event.closes_at)).to eq(false)
  end

  it "キャンセル済みの予約番号1を名簿に載せない" do
    Reservation.find(1).update!(status: "cancelled")
    expect(event.roster.pluck(:id)).to eq([2])
  end
end
