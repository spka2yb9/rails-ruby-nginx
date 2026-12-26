class Reservation < ApplicationRecord
  belongs_to :event
  belongs_to :account
  has_many :survey_answers, dependent: :destroy

  validates :name, presence: true
  scope :confirmed, -> { where(status: "confirmed") }
end
