class Reservation < ApplicationRecord
  class Conflict < StandardError; end

  belongs_to :event
  belongs_to :account
end
