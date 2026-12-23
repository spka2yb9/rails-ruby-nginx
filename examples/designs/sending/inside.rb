class BookingNotice
  #region deliver
  def self.deliver(ticket)
    SmtpMailbox.new.deliver(to: ticket.account.email, text: "予約を受け付けました")
  end
  #endregion
end
