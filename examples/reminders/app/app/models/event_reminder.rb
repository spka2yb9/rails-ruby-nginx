#region reminder
class EventReminder
  def self.targets(date)
    Reservation.confirmed.joins(:event).where(events: {starts_at: date.all_day})
  end

  def self.prepare(date)
    rows = targets(date).ids.map { |id| {reservation_id: id, kind: "reminder"} }
    OutboundMessage.insert_all(rows)
    rows.size
  end
  #endregion

  #region missing
  # 翌日のイベントに予約中なのに、リマインドを保存していない人数。
  def self.missing(now = Time.current)
    return 0 if now < now.change(hour: 19, min: 15)

    events = Event.where(starts_at: now.tomorrow.all_day)
    reminded = OutboundMessage.where(kind: "reminder").select(:reservation_id)
    Reservation.where(status: "confirmed", event: events)
      .where.not(id: reminded).count
  end
  #endregion
end
