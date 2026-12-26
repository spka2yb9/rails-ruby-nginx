class Organization < ApplicationRecord
  has_many :memberships
  has_many :events
end
