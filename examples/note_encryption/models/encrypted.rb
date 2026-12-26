#region model
class Reservation < ApplicationRecord
  encrypts :note
end
#endregion
