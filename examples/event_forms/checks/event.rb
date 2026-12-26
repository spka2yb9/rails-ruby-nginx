# frozen_string_literal: true

#region event
class Event < ApplicationRecord
  has_many :schedule_items, -> { order(:starts_at) }, dependent: :destroy
  accepts_nested_attributes_for :schedule_items,
                                allow_destroy: true, reject_if: :all_blank
  validate :schedule_times_must_differ

  private

  def schedule_times_must_differ
    rows = schedule_items.reject(&:marked_for_destruction?)
    times = rows.map(&:starts_at).tally
    same = rows.select { |row| row.starts_at && times[row.starts_at] > 1 }
    return if same.empty?

    same.each { |row| row.errors.add(:starts_at, "がほかの行と同じです") }
    errors.add(:base, "同じ開始時刻の行があります")
  end
end
#endregion

class ScheduleItem < ApplicationRecord
  belongs_to :event
  validates :starts_at, :title, presence: true
end
