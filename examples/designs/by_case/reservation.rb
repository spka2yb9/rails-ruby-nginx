class Reservation < ActiveRecord::Base
  #region source
  validates :source, inclusion: {in: %w[web host csv api]}
  #endregion
end
