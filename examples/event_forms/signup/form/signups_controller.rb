# frozen_string_literal: true

class SignupsController < SignupBaseController
  #region create
  def create
    @signup = SignupForm.new(signup_params)
    if @signup.save
      redirect_to @event, status: :see_other
    else
      render :new, status: 422
    end
  end

  private

  def signup_params
    params.expect(signup_form: [:email, :password, :name]).merge(event: @event)
  end
  #endregion
end
