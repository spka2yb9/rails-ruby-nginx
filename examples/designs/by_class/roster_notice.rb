class RosterNotice
  def self.deliver(ticket)
    Mailbox.deliver(to: ticket.account.email,
                    text: "主催者の名簿から予約を登録しました")
  end
end
