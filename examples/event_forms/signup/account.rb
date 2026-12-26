# frozen_string_literal: true

#region account
class Account < ApplicationRecord
  validates :email, presence: true, uniqueness: true
end
#endregion
