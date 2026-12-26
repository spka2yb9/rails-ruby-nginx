# frozen_string_literal: true

#region item
class ScheduleItem < ApplicationRecord
  belongs_to :event
  validates :starts_at, :title, presence: true
end
#endregion
