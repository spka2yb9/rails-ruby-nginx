class WebNotice
  #region deliver
  def self.deliver(ticket)
    Mailbox.deliver(to: ticket.account.email, text: "予約を受け付けました")
  end
  #endregion
end
