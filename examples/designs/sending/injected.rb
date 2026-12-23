class BookingNotice
  #region deliver
  def self.deliver(ticket, mailbox: SmtpMailbox.new)
    mailbox.deliver(to: ticket.account.email, text: "予約を受け付けました")
  end
  #endregion
end
