# AIが書いたテストとは別に、先輩が仕様から期待値を決めて足したテスト。
RSpec.describe "先輩が足したテスト" do
  include EventsHelper
  include ReservationsHelper
  before { travel_to Time.zone.local(2027, 8, 13, 14, 45) }

  let(:event) do
    Event.create!(organizer_id: 4, capacity: 3, closes_at: 1.week.from_now)
  end

  def book(*account_ids, **options)
    account_ids.each do |id|
      event.reservations.create!(account_id: id, name: "参加者#{id}", **options)
    end
  end

  it "締め切りを過ぎたイベントは「受付終了」と表示する" do
    event.update!(closes_at: 1.minute.ago)
    expect(seats_label(event)).to eq("受付終了")
  end

  it "キャンセル済みの予約を席に数えない" do
    book(1, 2)
    book(3, status: "cancelled")
    expect(seats_label(event)).to eq("残り1席")
  end

  it "案内の返事を待っている席を数える" do
    book(1, 3)
    event.waitlist_entries.create!(account_id: 2, name: "青木 葵").offer!
    expect(seats_label(event)).to eq("満席")
  end

  it "待っている人の数を表示する" do
    event.update!(waitlist_enabled: true)
    book(1, 5, 6)
    [[2, "青木 葵"], [3, "森"]].each do |account_id, name|
      event.waitlist_entries.create!(account_id:, name:)
    end
    expect(seats_label(event)).to eq("満席（2人が待っています）")
  end

  it "マイページに支払いの期限を表示する" do
    ticket = event.hold!(Account.find(1), "伊藤")
    expect(status_label(ticket)).to eq("8月13日15時までにお支払いください")
  end
end
