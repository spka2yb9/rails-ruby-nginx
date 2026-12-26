# frozen_string_literal: true

class Event < ActiveRecord::Base
  #region validation
  validates :starts_at, :ends_at, presence: true
  validates :ends_at, comparison: {greater_than: :starts_at},
                      if: -> { starts_at && ends_at }
  #endregion

  #region period
  def period = Period.new(starts_at:, ends_at:)
  #endregion

  #region overlapping
  scope :overlapping, ->(period) {
    where("starts_at < ? AND ends_at > ?",
      period.ends_at, period.starts_at)
  }
  #endregion
end
