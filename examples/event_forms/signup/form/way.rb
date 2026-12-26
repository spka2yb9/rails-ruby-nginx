# frozen_string_literal: true

#region way
def sign_up(event, **input)
  form = SignupForm.new(event:, **input)
  form.save ? [] : form.errors.full_messages
end
#endregion
