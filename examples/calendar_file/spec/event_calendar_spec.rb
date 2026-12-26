require_relative "../setup"
load ENV.fetch("CALENDAR")

RSpec.describe EventCalendar do
  let(:note) { Announcement.new(body: "1行目\n#{"長い案内" * 20}") }
  let(:event) do
    Event.create!(title: "星空案内, 秋の回", announcement: note,
                  starts_at: at(9, 4, 20), ends_at: at(9, 4, 21))
  end
  let(:ics) { EventCalendar.new(event).to_ics }

  it "開始時刻をUTCで書く" do
    expect(ics).to include("DTSTART:20270904T110000Z\r\n")
  end

  #region file
  it "カンマと改行を、仕様の書き方に変える" do
    expect(ics).to include('SUMMARY:星空案内\, 秋の回')
    expect(ics).to include('DESCRIPTION:1行目\n長い案内')
  end

  it "1行を75バイトまでにする" do
    expect(ics.split("\r\n").map(&:bytesize)).to all(be <= 75)
  end
  #endregion

  it "時刻を変えると、同じUIDでSEQUENCEが増える" do
    before = ics
    event.update!(starts_at: at(9, 4, 20, 30))
    after = EventCalendar.new(event).to_ics
    expect(after[/^UID:.*$/]).to eq before[/^UID:.*$/]
    numbers = [before, after].map { |text| text[/^SEQUENCE:(\d+)/, 1] }
    expect(numbers).to eq %w[0 1]
  end

  it "中止にすると、STATUSがCANCELLEDになる" do
    event.update!(called_off_at: Time.current)
    expect(ics).to include("STATUS:CANCELLED\r\n")
  end
end
