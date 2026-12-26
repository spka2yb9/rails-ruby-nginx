class User < ApplicationRecord
  devise :database_authenticatable, :registerable,
         :recoverable, :rememberable, :validatable
  has_many :reservations

  #region active
  def active_for_authentication?
    super && withdrawn_at.nil?
  end
  #endregion
end
