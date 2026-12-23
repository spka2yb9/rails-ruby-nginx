class BookingNotice
  #region deliver
  def self.deliver(ticket)
    guest = ticket.account.email
    host = ticket.event.organizer.email
    case ticket.source
    when "web"
      Mailbox.deliver(to: guest, text: "予約を受け付けました")
    when "host"
      Mailbox.deliver(to: guest, text: "主催者が予約を登録しました")
      Mailbox.deliver(to: host, text: "#{ticket.name}さんを登録しました")
    when "csv"
      Mailbox.deliver(to: guest, text: "主催者の名簿から予約を登録しました")
    when "api"
      nil # 案内サイトが通知する。
    end
  end
  #endregion
end
