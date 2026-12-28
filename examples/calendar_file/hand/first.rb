class EventCalendar
  def initialize(event)
    @event = event
  end

  def to_ics
    <<~ICS
      BEGIN:VCALENDAR
      VERSION:2.0
      PRODID:-//events.example.com//JA
      BEGIN:VEVENT
      UID:#{SecureRandom.uuid}
      DTSTAMP:#{time(Time.current)}
      DTSTART:#{time(@event.starts_at)}
      DTEND:#{time(@event.ends_at)}
      SUMMARY:#{@event.title}
      DESCRIPTION:#{@event.announcement&.body}
      END:VEVENT
      END:VCALENDAR
    ICS
  end

  private

  def time(value)
    value.strftime("%Y%m%dT%H%M%S")
  end
end
