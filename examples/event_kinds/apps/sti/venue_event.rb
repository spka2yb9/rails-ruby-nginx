# frozen_string_literal: true

class VenueEvent < Event
  validates :place, :rain_contact, presence: true

  def how_to_join
    "会場（#{place}）"
  end
end
