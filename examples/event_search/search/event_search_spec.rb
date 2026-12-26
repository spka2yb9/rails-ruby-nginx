# frozen_string_literal: true

RSpec.describe EventSearch do
  let(:host) { Account.find(4) }
  before { seed(events: []) }

  #region helpers
  def create_event(**changes)
    Event.create!(
      organizer: host, title: "観測会", kind: "venue", capacity: 3,
      starts_at: "2027-08-21 19:00", closes_at: "2027-08-20 18:00", **changes
    )
  end

  def search(**input) = EventSearch.new(input).results(host.hosted_events)
  #endregion

  #region to
  it "終了日のイベントを表示し、翌日のイベントは表示しない" do
    last_day = create_event(starts_at: "2027-08-22 18:00")
    create_event(starts_at: "2027-08-23 00:00")
    expect(search(to: "2027-08-22")).to eq [last_day]
  end
  #endregion

  it "選んだ開催方法のイベントだけを表示する" do
    online = create_event(kind: "online")
    create_event(kind: "venue")
    expect(search(kind: "online")).to eq [online]
  end

  it "残席のあるイベントだけを表示する" do
    vacant = create_event
    book(create_event(capacity: 1).id, 1)
    expect(search(vacant: "1")).to eq [vacant]
  end

  it "ほかの主催者のイベントを表示しない" do
    other = create_event(organizer: Account.find(5))
    other.guides << Guide.find_by!(name: "三浦")
    expect(search(q: "三浦")).to eq []
  end

  it "結果に、件数や並びの指定を続けられる" do
    3.times { create_event }
    expect(search.count).to eq 3
    expect(search.limit(2).size).to eq 2
  end
end
