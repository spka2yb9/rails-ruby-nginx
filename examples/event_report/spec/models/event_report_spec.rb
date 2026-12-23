# frozen_string_literal: true

RSpec.describe EventReport do
  include ActiveSupport::Testing::TimeHelpers

  before do
    [BookingChange, Reservation, Event].each(&:delete_all)
    travel_to Time.zone.local(2027, 8, 21, 9)
  end
  after { travel_back }

  let(:closes_at) { Time.zone.local(2027, 8, 20, 18) }

  def event(id: 7, capacity: 3)
    Event.create!(id:, capacity:, closes_at:, organizer_id: 4)
  end

  def book(event, status = "confirmed", created_at: 10.days.ago)
    event.reservations.create!(account_id: 1, name: "参加者", status:, created_at:)
  end

  def cancel(event, at)
    book(event, "cancelled").changes_log.create!(action: "cancelled", actor_id: 1, created_at: at)
  end

  def report(event) = EventReport.new(event).lines

  #region typical
  it "予約中が2件", :typical do
    event7 = event
    2.times { book(event7) }
    expect(report(event7)).to eq(["参加予定 2人（定員の66%）", "資料 2部", "今日の申し込み 0件"])
  end
  #endregion

  it "締め切り前のキャンセルが1件", :kinds do
    event7 = event
    book(event7)
    cancel(event7, closes_at - 1.day)
    expect(report(event7)).to eq(["参加予定 1人（定員の33%）", "資料 1部", "今日の申し込み 0件"])
  end

  it "締め切り後のキャンセルが1件", :kinds do
    event7 = event
    book(event7)
    cancel(event7, closes_at + 1.hour)
    expect(report(event7)).to eq(["参加予定 1人（定員の33%）", "締め切り後のキャンセル 1人", "資料 2部", "今日の申し込み 0件"])
  end

  #region held
  it "期限を過ぎた仮予約が1件", :kinds do
    event7 = event
    2.times { book(event7) }
    book(event7, "held")
    expect(report(event7)).to eq(["参加予定 3人（定員の100%）", "資料 2部", "今日の申し込み 0件"])
  end
  #endregion

  it "イベントID 8の写真教室", :kinds do
    event8 = event(id: 8)
    book(event8)
    expect(report(event8)).to eq(["参加予定 1人", "資料 1部", "今日の申し込み 0件"])
  end

  it "定員300人で予約中が299件", :edges do
    event12 = event(id: 12, capacity: 300)
    event12.reservations.insert_all!(Array.new(299) { {account_id: 1, name: "参加者", created_at: 1.month.ago} })
    expect(report(event12)).to eq(["参加予定 299人（定員の99%）", "資料 299部", "今日の申し込み 0件"])
  end

  it "締め切りちょうどのキャンセルが1件", :edges do
    event7 = event
    cancel(event7, closes_at)
    expect(report(event7)).to eq(["参加予定 0人（定員の0%）", "締め切り後のキャンセル 1人", "資料 1部", "今日の申し込み 0件"])
  end

  #region morning
  it "今日の朝8時に届いた申し込みが1件", :edges do
    event7 = event
    book(event7, created_at: Time.zone.local(2027, 8, 21, 8))
    expect(report(event7)).to eq(["参加予定 1人（定員の33%）", "資料 1部", "今日の申し込み 0件"])
  end
  #endregion
end
