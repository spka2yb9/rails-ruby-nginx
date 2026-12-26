class Event < ApplicationRecord
  has_many :reservations

  def full? = reservations.count >= capacity
  def label = name + '（満席）'
end
