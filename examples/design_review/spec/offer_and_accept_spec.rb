# 定員1人のイベントで、伊藤さんがキャンセルした席を青木さんに案内する。
#region spec
RSpec.describe "青木さんへの案内と承諾" do
  include ReservationsHelper
  let(:event) { Event.find(7) }
  let(:entry) { WaitlistEntry.find_by!(account_id: 2) }
  before do
    travel_to Time.zone.local(2027, 8, 16, 18)
    entry.offer!
  end

  it "期限内に承諾すると予約を確定する" do
    entry.accept!
    expect(event.reservations.confirmed.pluck(:account_id)).to include(2)
  end

  it "期限を過ぎた承諾を受け付けない" do
    travel_to entry.offered_until + 1.minute
    entry.accept!
    expect(event.reservations.confirmed.pluck(:account_id)).not_to include(2)
  end

  it "マイページに支払いの案内を表示しない" do
    labels = event.reservations.where(account_id: 2).map { |r| status_label(r) }
    expect(labels).not_to include(a_string_including("お支払い"))
  end
end
#endregion
