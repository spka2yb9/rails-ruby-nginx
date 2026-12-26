# frozen_string_literal: true

RSpec.describe EventSearch do
  let(:host) { Account.find(4) }
  before { seed(events: []) }

  def create_event(**changes)
    Event.create!(
      organizer: host, title: "観測会", kind: "venue", capacity: 3,
      starts_at: "2027-08-21 19:00", closes_at: "2027-08-20 18:00", **changes
    )
  end

  def search(**input) = EventSearch.new(input).results(host.hosted_events)

  #region to
  it "終了日のイベントを表示する" do
    last_day = create_event(starts_at: "2027-08-22 18:00")
    expect(search(to: "2027-08-22")).to eq [last_day]
  end
  #endregion

  it "選んだ開催方法のイベントを表示する" do
    online = create_event(kind: "online")
    expect(search(kind: "online")).to eq [online]
  end

  it "残席のあるイベントを表示する" do
    vacant = create_event
    expect(search(vacant: "1")).to eq [vacant]
  end
end
