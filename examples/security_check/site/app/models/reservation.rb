class Reservation < ApplicationRecord
  belongs_to :event
  belongs_to :account
  validates :name, presence: true
end
