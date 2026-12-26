#region model
class Reservation < ApplicationRecord
  encrypts :note, deterministic: true
end
#endregion
