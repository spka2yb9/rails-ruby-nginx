# frozen_string_literal: true

# 計算した残席数をキャッシュする書き方
module Seats
  module Timed
    #region timed
    def shown_seats
      Rails.cache.fetch("events/#{id}/seats", expires_in: 1.minute) { seats_left }
    end
    #endregion
  end

  module Versioned
    #region versioned
    def shown_seats
      Rails.cache.fetch([self, "seats"], expires_in: 1.day) { seats_left }
    end
    #endregion
  end

  module Raced
    #region raced
    def shown_seats
      Rails.cache.fetch("events/#{id}/seats", expires_in: 1.minute,
                        race_condition_ttl: 10.seconds) { seats_left }
    end
    #endregion
  end

  module Warmed
    #region warmed
    def shown_seats = Rails.cache.read("events/#{id}/seats") || seats_left

    def refresh_seats
      Rails.cache.write("events/#{id}/seats", seats_left, expires_in: 5.minutes)
    end
    #endregion
  end
end

# 予約が変わったときにキャッシュを更新する書き方。Reservation に追加する。
module SeatChange
  TOUCH = lambda do
    #region touch
    belongs_to :event, touch: true
    #endregion
  end
  AFTER = lambda do
    #region after
    after_commit { Rails.cache.delete("events/#{event_id}/seats") }
    #endregion
  end
  BEFORE = lambda do
    #region before
    after_save { Rails.cache.delete("events/#{event_id}/seats") }
    #endregion
  end
end

#region cached_intake
class CachedIntake
  def self.call(event:, account:, name:, source:)
    raise Reservation::Conflict, "full" if event.shown_seats.zero?

    event.reservations.create!(account:, name:, source:)
  end
end
#endregion
