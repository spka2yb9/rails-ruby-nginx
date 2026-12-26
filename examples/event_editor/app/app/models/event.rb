class Event < ApplicationRecord
  #region reservations
  has_many :reservations, dependent: :restrict_with_error
  #endregion

  #region validations
  validates :title, :starts_at, :ends_at, presence: true
  validates :capacity, numericality: {only_integer: true, greater_than: 0}
  validates :ends_at, comparison: {greater_than: :starts_at},
                      if: -> { starts_at && ends_at }
  #endregion
end
