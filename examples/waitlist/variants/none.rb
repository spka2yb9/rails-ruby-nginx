# イベントの行をロックしない。
class Event
  def with_lock = transaction { reload; yield }
end
