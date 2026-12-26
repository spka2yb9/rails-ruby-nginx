class Login < ApplicationRecord
  belongs_to :account
  belongs_to :identity, optional: true
end
