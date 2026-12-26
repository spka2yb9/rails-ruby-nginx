# frozen_string_literal: true

#region visit
class VisitEvent < Event
  validates :place, :rain_contact, presence: true

  def how_to_join
    "#{place}の教室に集まってください"
  end
end
#endregion
