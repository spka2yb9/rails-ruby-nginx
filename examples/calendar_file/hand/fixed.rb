class EventCalendar
  def initialize(event)
    @event = event
  end

  def to_ics
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//events.example.com//JA",
             "BEGIN:VEVENT",
             *properties.map { |name, value| "#{name}:#{value}" },
             "END:VEVENT", "END:VCALENDAR"]
    lines.map { |line| fold(line) + "\r\n" }.join
  end

  private

  #region values
  def properties
    {
      UID: uid,
      SEQUENCE: @event.lock_version,
      STATUS: @event.called_off_at ? "CANCELLED" : "CONFIRMED",
      DTSTAMP: utc(@event.updated_at),
      DTSTART: utc(@event.starts_at),
      DTEND: utc(@event.ends_at),
      SUMMARY: text(@event.title),
      DESCRIPTION: text(@event.announcement&.body.to_s)
    }
  end

  def uid
    url = "https://events.example.com/events/#{@event.id}"
    Digest::UUID.uuid_v5(Digest::UUID::URL_NAMESPACE, url)
  end

  def utc(value)
    value.utc.strftime("%Y%m%dT%H%M%SZ")
  end
  #endregion

  #region text
  # \ ; , の前には \ を付け、改行は \n という2文字に変える。
  def text(value)
    value.gsub(/[\\;,]/) { |mark| "\\#{mark}" }.gsub(/\r?\n/, "\\n")
  end

  # 75バイトを超える前に、文字の途中を避けて改行する。続きの行は空白で始める。
  def fold(line)
    rows = [""]
    line.each_char do |char|
      rows.push(" ") if rows.last.bytesize + char.bytesize > 75
      rows[-1] += char
    end
    rows.join("\r\n")
  end
  #endregion
end
