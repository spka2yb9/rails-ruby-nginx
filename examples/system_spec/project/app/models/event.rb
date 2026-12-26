class Event < ActiveRecord::Base
  has_many :reservations
end
