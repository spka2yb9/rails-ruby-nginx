# frozen_string_literal: true

class SignupsController < SignupBaseController
  #region create
  def create
    Account.transaction do
      account = Account.create!(signup_params.slice(:email, :password))
      @event.reserve!(account, signup_params[:name])
    end
    redirect_to @event, status: :see_other
  end
  #endregion
end
