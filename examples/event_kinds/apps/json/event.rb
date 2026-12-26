# frozen_string_literal: true

class Event < ApplicationRecord
  enum :kind, { venue: "venue", online: "online" }, validate: true
  store_accessor :details, :place, :rain_contact, :join_url, :recording_until
  scope :joinable_online, -> { online }

  validates :place, :rain_contact, presence: true, if: :venue?
  validates :join_url, :recording_until, presence: true, if: :online?

  def how_to_join
    online? ? "オンライン" : "会場（#{place}）"
  end
end
