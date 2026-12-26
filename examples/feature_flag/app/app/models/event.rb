class Event < ApplicationRecord
  belongs_to :organizer, class_name: "Account"
  has_many :reservations
end
