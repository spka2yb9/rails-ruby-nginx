class AnnounceOneJob < ApplicationJob
  queue_as :mailers

  #region one
  def perform(reservation)
    return unless reservation.status == "confirmed"

    Announcement.deliver(reservation)
  end
  #endregion
end
