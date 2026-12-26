class Reservation < ApplicationRecord
  belongs_to :event
  belongs_to :account
  has_many :outbound_messages
  scope :confirmed, -> { where(status: "confirmed") }
end
