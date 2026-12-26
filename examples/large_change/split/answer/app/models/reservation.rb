class Reservation < ApplicationRecord
  belongs_to :event
  belongs_to :account
  has_one :survey_answer, dependent: :destroy
  generates_token_for :survey, expires_in: 30.days

  validates :name, presence: true
  scope :confirmed, -> { where(status: "confirmed") }
end
