# frozen_string_literal: true

class Reservation
  #region validation
  validates :account_id, uniqueness: {
    scope: :event_id, conditions: -> { confirmed }
  }
  #endregion
end
