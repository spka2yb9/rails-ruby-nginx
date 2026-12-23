RSpec.describe "ローカルのSMTPサーバーに送信するテスト" do
  before { reset_events }

  let(:ticket) { Reservation.find(1) }

  #region spec
  it "申し込んだ人に通知する" do
    server = TestMailServer.start
    ENV["SMTP_PORT"] = server.port

    BookingNotice.deliver(ticket)

    expect(server.letters).to eq(["To: ito@example.test\n\n予約を受け付けました"])
  end
  #endregion
end
