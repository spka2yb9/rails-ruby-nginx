class SeatReportJob < ApplicationJob
  #region perform
  def perform(event)
    count = event.reservations.confirmed.count
    Sidekiq.redis { |r| r.call("RPUSH", "outbox", "主催者　予約#{count}件") }
  end
  #endregion
end
