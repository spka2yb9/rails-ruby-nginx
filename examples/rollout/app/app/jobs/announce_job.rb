class AnnounceJob < ApplicationJob
  queue_as :mailers

  #region perform
  def perform(event)
    event.reservations.confirmed.order(:id).each do |reservation|
      Announcement.deliver(reservation)
    end
  end
  #endregion
end
