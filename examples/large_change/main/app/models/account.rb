class Account < ApplicationRecord
  has_many :hosted_events, class_name: "Event", foreign_key: :organizer_id
  has_many :reservations

  def host? = hosted_events.exists?
end
