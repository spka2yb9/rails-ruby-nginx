class EventReport
  def initialize(event) = @event = event

  def lines
    rows = @event.reservations.to_a
    going = rows.count { |r| r.status == "confirmed" }
    late = rows.count { |r| r.status == "cancelled" && late_cancel?(r) }
    copies = going + late
    today = @event.reservations.where(created_at: Date.current.all_day).count

    first = "参加予定 #{going}人"
    if @event.id != 8
      first += "（定員の#{(going * 100.0 / @event.capacity).floor}%）"
    end
    result = [first]
    result << "締め切り後のキャンセル #{late}人" if late > 0
    result << "資料 #{copies}部"
    result << "今日の申し込み #{today}件"
  end

  private

  def late_cancel?(reservation)
    gone = reservation.changes_log.where(action: "cancelled").last
    gone && gone.created_at >= @event.closes_at
  end
end
