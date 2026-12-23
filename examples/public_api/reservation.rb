class Reservation < ActiveRecord::Base
  validates :source, inclusion: {in: %w[web host csv api]}
end
