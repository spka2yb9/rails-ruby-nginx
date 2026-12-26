class Event < ApplicationRecord
  belongs_to :organizer, class_name: "Account"
  has_many :reservations
  has_many :survey_answers, through: :reservations

  def average_rating
    survey_answers.average(:rating)&.round(1)
  end
end
