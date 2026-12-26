class Event < ApplicationRecord
  has_many :reservations

  def full? = reservations.count >= capacity
end
