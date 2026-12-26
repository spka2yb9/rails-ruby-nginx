class Reservation < ApplicationRecord
  belongs_to :event
  validates :name, presence: true
end
