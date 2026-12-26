class Member < ApplicationRecord
  has_many :enrollments
  validates :name, :email, presence: true
end
