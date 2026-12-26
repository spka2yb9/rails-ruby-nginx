# frozen_string_literal: true

class StreamDetail < ApplicationRecord
  has_one :event, as: :detail
  validates :join_url, :recording_until, presence: true

  def how_to_join
    "オンライン"
  end
end
