class LoginsController < ApplicationController
  skip_before_action :require_account
  rate_limit to: 10, within: 3.minutes, only: :create

  def new; end

  #region create
  def create
    account = Account.authenticate_by(email: params[:email],
                                      password: params[:password])
    return render :new, status: :unprocessable_content unless account

    if account.otp_secret
      reset_session
      session[:otp] = {"account_id" => account.id, "until" => 5.minutes.from_now.to_i}
      return redirect_to new_login_code_path, status: :see_other
    end

    start_login(account)
    redirect_to events_path, status: :see_other
  end
  #endregion
end
