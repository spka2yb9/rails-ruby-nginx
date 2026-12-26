class Reservation < ApplicationRecord
  belongs_to :event

  scope :confirmed, -> { where(status: "confirmed") }
end
