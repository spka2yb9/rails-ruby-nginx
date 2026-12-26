# frozen_string_literal: true

class VenueDetail < ApplicationRecord
  belongs_to :event
  validates :place, :rain_contact, presence: true
end
