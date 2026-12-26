# frozen_string_literal: true

#region totals
class EventTotals
  # 日本時間の1か月に入った予約の件数を、イベントごとに数える。
  def self.for(month)
    ActiveRecord::Base.connected_to(role: :reading) do
      Reservation.where(created_at: month.in_time_zone.all_month)
                 .group(:event_id).count
    end
  end
end
#endregion
