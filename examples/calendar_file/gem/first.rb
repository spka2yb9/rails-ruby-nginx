class EventCalendar
  def initialize(event)
    @event = event
  end

  def to_ics
    calendar = Icalendar::Calendar.new
    calendar.event do |item|
      item.dtstart = @event.starts_at
      item.dtend = @event.ends_at
      item.summary = @event.title
      item.description = @event.announcement&.body
    end
    calendar.to_ical
  end
end
