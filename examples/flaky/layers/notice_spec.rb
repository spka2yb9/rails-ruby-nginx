RSpec.describe "通知" do
  before do
    reset_events
    Mailbox::LETTERS.clear
  end

  def notify(source)
    ticket = Reservation.create!(event_id: 7, account_id: 3, name: "森", source:)
    BookingNotice.deliver(ticket)
    Mailbox::LETTERS
  end

  it "本人が申し込むと、本人だけに通知する" do
    expect(notify("web")).to eq([%w[mori 予約を受け付けました]])
  end

  it "主催者が代理で登録すると、本人と主催者に通知する" do
    expect(notify("host").map(&:first)).to eq(%w[mori host])
  end

  it "APIから申し込んだときは通知しない" do
    expect(notify("api")).to eq([])
  end
end
