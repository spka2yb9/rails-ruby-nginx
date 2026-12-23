RSpec.describe "送信用のオブジェクトを引数で受け取るコード" do
  before { reset_events }

  let(:ticket) { Reservation.find(1) }

  #region spec
  it "申し込んだ人に通知する" do
    mailbox = ListMailbox.new

    BookingNotice.deliver(ticket, mailbox:)

    expect(mailbox.letters).to eq([["ito@example.test", "予約を受け付けました"]])
  end
  #endregion
end
