class SurveyAnswer < ApplicationRecord
  RATINGS = {5 => "とても満足", 4 => "満足", 3 => "ふつう", 2 => "不満", 1 => "とても不満"}.freeze

  belongs_to :reservation

  validates :rating, inclusion: {in: RATINGS.keys}
  validates :comment, length: {maximum: 500}

  def rating_label
    RATINGS.fetch(rating)
  end
end
