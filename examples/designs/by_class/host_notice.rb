class HostNotice
  #region deliver
  def self.deliver(ticket)
    Mailbox.deliver(to: ticket.account.email, text: "主催者が予約を登録しました")
    Mailbox.deliver(to: ticket.event.organizer.email,
                    text: "#{ticket.name}さんを登録しました")
  end
  #endregion
end
