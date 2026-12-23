#region organization
class Organization < ActiveRecord::Base
  has_many :memberships
  has_many :events
  has_many :reservations, through: :events
end

class Membership < ActiveRecord::Base
  belongs_to :organization
  belongs_to :account
end
#endregion
