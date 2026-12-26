# frozen_string_literal: true

#region event
class Event < ApplicationRecord
  has_many :schedule_items, -> { order(:starts_at) }, dependent: :destroy
  accepts_nested_attributes_for :schedule_items,
                                allow_destroy: true, reject_if: :all_blank
end
#endregion
