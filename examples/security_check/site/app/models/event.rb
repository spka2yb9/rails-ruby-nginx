class Event < ApplicationRecord
  belongs_to :organizer, class_name: "Account"
  has_many :reservations
  has_many :roster_imports

  def seats_left = capacity - reservations.count
end
