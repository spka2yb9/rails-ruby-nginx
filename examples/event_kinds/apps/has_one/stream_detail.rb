# frozen_string_literal: true

class StreamDetail < ApplicationRecord
  belongs_to :event
  validates :join_url, :recording_until, presence: true
end
