# frozen_string_literal: true

class VenueEvent < Event
  validates :place, :rain_contact, presence: true

  def how_to_join
    "集合場所は#{place}です"
  end

  def reminder
    "雨天時は#{rain_contact}で連絡します"
  end
end
