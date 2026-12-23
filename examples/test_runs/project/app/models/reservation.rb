class Reservation < ActiveRecord::Base
  class Closed < StandardError; end
  class Conflict < StandardError; end

  belongs_to :event
  belongs_to :account
  has_many :changes_log, class_name: "BookingChange"
  validates :name, presence: true
  scope :confirmed, -> { where(status: "confirmed") }
end
