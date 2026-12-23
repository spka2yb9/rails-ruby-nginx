class BookingNotice
  def self.deliver(ticket, mailbox:)
    mailbox.deliver(to: ticket.account.email, text: "予約を受け付けました")
  end
end
