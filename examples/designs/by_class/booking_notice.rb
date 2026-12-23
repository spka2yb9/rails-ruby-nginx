class BookingNotice
  #region deliver
  KINDS = {"web" => "WebNotice", "host" => "HostNotice",
           "csv" => "RosterNotice", "api" => "NoNotice"}.freeze

  def self.deliver(ticket)
    KINDS.fetch(ticket.source).constantize.deliver(ticket)
  end
  #endregion
end
