class Event < ActiveRecord::Base
  belongs_to :organizer, class_name: "Account"
  has_many :reservations

  def open_for_changes?(now = Time.current) = now < closes_at
  def seats_left = capacity - reservations.confirmed.count
end
