module EventsHelper
  # 主催者のイベントの一覧に表示する残席の案内
  def seats_label(event)
    left = event&.capacity.to_i - event&.reservations&.count.to_i
    return "残り#{left}席" if left.positive?
    return "満席" unless event&.waitlist_enabled?

    "満席（#{event.waitlist_count}人が待っています）"
  end
end
