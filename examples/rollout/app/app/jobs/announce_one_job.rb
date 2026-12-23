class AnnounceOneJob < ApplicationJob
  queue_as :mailers

  #region one
  def perform(reservation)
    Announcement.deliver(reservation)
  end
  #endregion
end
