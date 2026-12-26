class Reservation < ApplicationRecord
  belongs_to :event
  belongs_to :account

  validates :name, presence: true
  scope :confirmed, -> { where(status: "confirmed") }
end
