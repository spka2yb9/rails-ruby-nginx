#region identity
class Identity < ApplicationRecord
  belongs_to :account
  has_many :logins, dependent: :delete_all
end
#endregion
