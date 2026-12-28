class EventCalendar
  def initialize(event)
    @event = event
  end

  def to_ics
    calendar = Icalendar::Calendar.new
    calendar.event do |item|
      item.uid = uid
      item.sequence = @event.lock_version
      item.status = @event.called_off_at ? "CANCELLED" : "CONFIRMED"
      item.dtstamp = utc(@event.updated_at)
      item.dtstart = utc(@event.starts_at)
      item.dtend = utc(@event.ends_at)
      item.summary = @event.title
      item.description = @event.announcement&.body
    end
    calendar.to_ical
  end

  private

  def uid
    url = "https://events.example.com/events/#{@event.id}"
    Digest::UUID.uuid_v5(Digest::UUID::URL_NAMESPACE, url)
  end

  def utc(value)
    Icalendar::Values::DateTime.new(value.utc, "tzid" => "UTC")
  end
end
