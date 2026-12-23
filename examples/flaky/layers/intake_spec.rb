RSpec.describe "予約の受付処理" do
  before { reset_events }

  let(:event) { Event.find(7) }

  def book(source: "web") = BookingIntake.call(event:, account: Account.find(3), name: "森", source:)

  it "空席があれば予約を登録する" do
    expect(book).to have_attributes(name: "森", status: "confirmed")
  end

  it "満席なら予約を受け付けない" do
    event.update!(capacity: 1)
    expect { book }.to raise_error(Reservation::Conflict)
  end

  it "同じ人の2回目の申し込みを受け付けない" do
    book
    expect { book }.to raise_error(Reservation::Conflict)
  end

  it "締め切りを過ぎたら予約を受け付けない" do
    event.update!(closes_at: 1.second.ago)
    expect { book }.to raise_error(Reservation::Closed)
  end

  #region actor
  it "主催者が登録した予約の履歴に、主催者を残す", :actor do
    ticket = book(source: "host")

    expect(ticket.changes_log.pluck(:actor_id)).to eq([event.organizer_id])
  end
  #endregion
end
