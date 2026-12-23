class ArchiveEventsJob < ApplicationJob
  def perform(now = Time.current)
    Event.joins(:reservations).distinct.where(starts_at: ..now)
         .update_all(archived_at: now)
  end
end
