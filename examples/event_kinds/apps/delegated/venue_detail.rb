# frozen_string_literal: true

#region detail
class VenueDetail < ApplicationRecord
  has_one :event, as: :detail
  validates :place, :rain_contact, presence: true

  def how_to_join
    "会場（#{place}）"
  end
end
#endregion
