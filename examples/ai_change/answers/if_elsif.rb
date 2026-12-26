module EventsHelper
  # 主催者のイベントの一覧に表示する残席の案内
  def seats_label(event)
    left = event.capacity - event.reservations.count
    if left.positive?
      "残り#{left}席"
    elsif event.waitlist_enabled?
      "満席（#{event.waitlist_count}人が待っています）"
    else
      "満席"
    end
  end
end
