# frozen_string_literal: true

class Event < ApplicationRecord
  has_many :schedule_items, -> { order(:starts_at) }, dependent: :destroy
  accepts_nested_attributes_for :schedule_items, allow_destroy: true, reject_if: :all_blank
end

#region item
class ScheduleItem < ApplicationRecord
  belongs_to :event
  validates :starts_at, :title, presence: true
  validates :starts_at, uniqueness: { scope: :event_id }
end
#endregion
