# frozen_string_literal: true

class Event < ApplicationRecord
  enum :kind, { venue: "venue", online: "online", visit: "visit" }, validate: true
  validates :place, :rain_contact, presence: true, unless: :online?
  validates :join_url, :recording_until, presence: true, if: :online?
end
