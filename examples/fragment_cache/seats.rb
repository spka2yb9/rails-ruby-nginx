# frozen_string_literal: true

# 残席数に、数えた時刻も付けて保存するように変える。
module SeatShapes
  module Number
    #region number
    def shown_seats
      Rails.cache.fetch("events/#{id}/seats", expires_in: 1.minute) { seats_left }
    end
    #endregion
  end

  module WithTime
    #region with_time
    def shown_seats
      Rails.cache.fetch("events/#{id}/seats", expires_in: 1.minute) do
        { left: seats_left, at: Time.current }
      end
    end
    #endregion
  end

  module Versioned
    #region versioned
    def shown_seats
      Rails.cache.fetch("events/#{id}/seats/v2", expires_in: 1.minute) do
        { left: seats_left, at: Time.current }
      end
    end
    #endregion
  end
end

# 予約が多い順の3件を、1時間保存する。
module Popular
  module Records
    #region records
    def popular
      Rails.cache.fetch("popular_events", expires_in: 1.hour) do
        joins(:reservations).group(:id)
          .order(Arel.sql("COUNT(*) DESC")).limit(3).to_a
      end
    end
    #endregion
  end

  module Ids
    #region ids
    def popular
      ids = Rails.cache.fetch("popular_event_ids", expires_in: 1.hour) do
        joins(:reservations).group(:id)
          .order(Arel.sql("COUNT(*) DESC")).limit(3).pluck(:id)
      end
      in_order_of(:id, ids)
    end
    #endregion
  end
end
