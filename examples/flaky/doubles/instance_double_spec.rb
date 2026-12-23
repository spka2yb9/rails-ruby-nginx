RSpec.describe "本物のクラスにあるメソッドかを確認するinstance_double" do
  before { reset_events }

  let(:ticket) { Reservation.find(1) }

  #region spec
  it "申し込んだ人に通知する" do
    mailbox = instance_double(SmtpMailbox, deliver: nil)

    BookingNotice.deliver(ticket, mailbox:)

    expect(mailbox).to have_received(:deliver)
      .with(to: "ito@example.test", text: "予約を受け付けました")
  end
  #endregion
end
