class User < ApplicationRecord
  #region modules
  devise :database_authenticatable, :registerable,
         :recoverable, :rememberable, :validatable
  #endregion
  has_many :reservations
end
