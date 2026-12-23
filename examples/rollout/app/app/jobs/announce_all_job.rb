class AnnounceAllJob < ApplicationJob
  queue_as :mailers

  #region split
  def perform(event)
    rows = event.reservations.confirmed.order(:id)
    ActiveJob.perform_all_later(rows.map { |row| AnnounceOneJob.new(row) })
  end
  #endregion
end
