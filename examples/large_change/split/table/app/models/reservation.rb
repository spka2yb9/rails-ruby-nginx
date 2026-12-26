class Reservation < ApplicationRecord
  belongs_to :event
  belongs_to :account
  has_one :survey_answer, dependent: :destroy

  validates :name, presence: true
  scope :confirmed, -> { where(status: "confirmed") }
end
