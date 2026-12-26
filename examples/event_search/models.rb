# frozen_string_literal: true

class Event
  enum :kind, { venue: "venue", online: "online" }, validate: true
  has_many :schedule_items
  #region confirmed
  has_many :confirmed_reservations, -> { confirmed }, class_name: "Reservation"
  #endregion

  #region vacant
  scope :vacant, -> { where(<<~SQL) }
    (SELECT COUNT(*) FROM reservations
     WHERE reservations.event_id = events.id
       AND reservations.status = 'confirmed'
    ) < events.capacity
  SQL
  #endregion
end

class Guide
  has_many :schedule_items

  #region named
  scope :named, ->(word) { where("guides.name LIKE ?", "%#{sanitize_sql_like(word)}%") }
  #endregion
end

class ScheduleItem < ApplicationRecord
  belongs_to :event
  belongs_to :guide, optional: true
end
