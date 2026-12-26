class Membership < ApplicationRecord
  belongs_to :organization
  belongs_to :account
end
