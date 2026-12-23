class EntryCodeJob < ApplicationJob
  queue_as :mailers

  #region v8
  def perform(reservation)
    limit = reservation.event.starts_at.change(hour: 18)
    Announcement.entry(reservation, "変更は#{limit.strftime('%-m月%-d日%H時')}まで")
  end
  #endregion
end
