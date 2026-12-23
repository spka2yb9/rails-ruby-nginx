RSpec.describe BookingNotice, type: :model do
  #region spec
  it "申し込んだ人に通知する" do
    ticket = create(:reservation)
    mailbox = ListMailbox.new

    BookingNotice.deliver(ticket, mailbox:)

    expect(mailbox.letters.map(&:first)).to eq(["guest2@example.test"])
  end
  #endregion
end
