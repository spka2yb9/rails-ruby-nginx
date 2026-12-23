# frozen_string_literal: true

RSpec.describe "当日の受付" do
  let(:staff) { ActionDispatch::Integration::Session.new(Rails.application) }

  def fetch(path)
    staff.get(path)
    staff.response.parsed_body
  end

  it "名簿に参加者の名前を表示する" do
    expect(fetch("/events/7/roster")).to eq ["伊藤", "青木 葵", "アレクサンドラ・ヴァシリエヴナ"]
  end

  it "名札の名前を30バイト以内にする" do
    expect(fetch("/events/7/labels")).to eq ["伊藤", "青木 葵", "アレクサンドラ・ヴァ"]
  end

  it "開催が終わったイベントを過去の一覧に移す" do
    ArchiveEventsJob.perform_now(Time.zone.local(2027, 8, 30))
    expect(Event.where.not(archived_at: nil).pluck(:id)).to eq [7]
  ensure
    Event.update_all(archived_at: nil)
  end

  it "座席表の名前を15バイト以内にする", :seat_map do
    expect(fetch("/events/7/seat_map")).to eq ["伊藤", "青木 葵", "アレクサン"]
  end
end
