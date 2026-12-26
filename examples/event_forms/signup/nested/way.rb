# frozen_string_literal: true

#region way
def sign_up(event, name:, **input)
  booking = { event_id: event.id, name: }
  account = Account.new(**input, reservations_attributes: [booking])
  account.save ? [] : account.errors.full_messages
end
#endregion
