# frozen_string_literal: true

#region daily
DAY = Arel.sql("DATE(CONVERT_TZ(created_at, '+00:00', '+09:00'))")

def daily_counts
  Reservation.group(DAY).order(DAY).count
end
#endregion

#region filled
def daily_counts_between(from, to)
  counts = daily_counts
  (from..to).to_h { |day| [day, counts.fetch(day, 0)] }
end
#endregion

#region running
def running_counts
  daily = Reservation.select("#{DAY} AS day, COUNT(*) AS total").group("day")
  Reservation.with(daily:).from("daily")
             .select("day, total, SUM(total) OVER (ORDER BY day) AS running")
             .order(:day)
end
#endregion

#region latest
def latest_reservations
  ranked = Reservation.select(:id, :event_id, :name, :created_at, <<~SQL)
    ROW_NUMBER() OVER (
      PARTITION BY event_id ORDER BY created_at DESC, id DESC
    ) AS position
  SQL
  Reservation.with(ranked:).from("ranked AS reservations")
             .where("position = 1").order(:event_id)
end
#endregion
