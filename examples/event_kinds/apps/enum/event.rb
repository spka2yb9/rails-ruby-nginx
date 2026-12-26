# frozen_string_literal: true

class Event < ApplicationRecord
  #region enum
  enum :kind, { venue: "venue", online: "online" }, validate: true
  #endregion
  scope :joinable_online, -> { online }

  #region validates
  validates :place, :rain_contact, presence: true, if: :venue?
  validates :join_url, :recording_until, presence: true, if: :online?
  #endregion

  def how_to_join
    online? ? "オンライン" : "会場（#{place}）"
  end
end
