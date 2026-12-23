# 定員1人のイベントで、伊藤さんがキャンセルした席を青木さんに案内している。
#region spec
RSpec.describe "青木さんに案内中の席" do
  let(:event) { Event.find(7) }
  let(:mori) { Account.find(3) }
  before { WaitlistEntry.find_by!(account_id: 2).offer! }

  it "募集ページの残席数に入れない" do
    expect(event.seats_left).to eq(0)
  end

  it "ほかの人の申し込みを受け付けない" do
    expect { BookingIntake.call(event:, account: mori, name: "森", source: "web") }
      .to raise_error(Reservation::Conflict, "full")
  end

  it "ほかの人の仮予約を受け付けない" do
    expect { event.hold!(mori, "森") }.to raise_error(Reservation::Conflict, "full")
  end

  it "期限の後に支払いが終わった仮予約を確定しない" do
    late = event.reservations.create!(account: mori, name: "森", status: "held",
                                      held_until: 1.minute.ago)
    expect(late.confirm).to be(false)
  end
end
#endregion
