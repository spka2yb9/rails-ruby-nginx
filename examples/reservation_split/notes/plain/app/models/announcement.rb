class Announcement < ApplicationRecord
  belongs_to :event
  validates :body, length: {in: 1..200}
end
