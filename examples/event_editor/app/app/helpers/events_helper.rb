module EventsHelper
  def event_schedule(event)
    "#{l event.starts_at, format: :event}〜#{l event.ends_at, format: :clock}"
  end
end
