# frozen_string_literal: true

class Event < ApplicationRecord
  #region relations
  has_one :venue_detail, dependent: :destroy
  has_one :stream_detail, dependent: :destroy
  #endregion
  scope :joinable_online, -> { joins(:stream_detail) }

  #region way
  def how_to_join
    venue_detail ? "会場（#{venue_detail.place}）" : "オンライン"
  end
  #endregion
end
