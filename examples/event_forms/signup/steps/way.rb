# frozen_string_literal: true

#region way
def sign_up(event, name:, **input)
  account = Account.create!(**input)
  event.reserve!(account, name)
  []
rescue ActiveRecord::RecordInvalid,
       Reservation::Closed, Reservation::Conflict => e
  [e.message]
end
#endregion
