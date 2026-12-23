class BookingChange < ActiveRecord::Base
  belongs_to :reservation
  belongs_to :actor, class_name: "Account"
end
