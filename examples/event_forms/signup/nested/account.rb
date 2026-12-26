# frozen_string_literal: true

#region account
class Account < ApplicationRecord
  has_many :reservations
  accepts_nested_attributes_for :reservations
end
#endregion
