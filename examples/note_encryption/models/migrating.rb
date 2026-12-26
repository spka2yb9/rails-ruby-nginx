#region model
class Reservation < ApplicationRecord
  encrypts :note, support_unencrypted_data: true
end
#endregion
