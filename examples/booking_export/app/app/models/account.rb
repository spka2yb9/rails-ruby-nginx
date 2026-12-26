class Account < ApplicationRecord
  has_secure_password
  has_many :logins
  has_many :hosted_events, class_name: "Event", foreign_key: :organizer_id
  has_many :booking_exports
end
