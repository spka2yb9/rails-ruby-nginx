RSpec.describe "送信用のオブジェクトをメソッドの中で作るコード" do
  before { reset_events }

  let(:ticket) { Reservation.find(1) }

  #region spec
  it "申し込んだ人に通知する" do
    letters = []
    smtp = instance_double(Net::SMTP)
    allow(Net::SMTP).to receive(:start).and_yield(smtp)
    allow(smtp).to receive(:send_message) { |text, _from, to| letters << [to, text] }

    BookingNotice.deliver(ticket)

    expect(letters).to match([["ito@example.test", /予約を受け付けました/]])
  end
  #endregion
end
