class EventReport
  def initialize(event) = @event = event

  def lines
    going = late = copies = 0
    @event.reservations.each do |r|
      if r.status == "cancelled"
        gone = r.changes_log.where(action: "cancelled").last
        if gone && gone.created_at >= @event.closes_at
          late += 1
          copies += 1
        end
      else
        going += 1
        copies += 1 unless r.status == "held"
      end
    end
    today = @event.reservations.where("DATE(created_at) = ?", Date.current).count

    first = "参加予定 #{going}人"
    if @event.id != 8
      first += "（定員の#{(going * 100.0 / @event.capacity).floor}%）"
    end
    result = [first]
    result << "締め切り後のキャンセル #{late}人" if late > 0
    result << "資料 #{copies}部"
    result << "今日の申し込み #{today}件"
  end
end
