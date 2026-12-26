#region model
class Reservation < ApplicationRecord
  encrypts :note, previous: {deterministic: true}
end
#endregion
