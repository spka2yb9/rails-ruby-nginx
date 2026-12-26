class LoginsController < ApplicationController
  skip_before_action :require_account
  #region limit
  rate_limit to: 10, within: 3.minutes, only: :create
  #endregion

  def new; end

  #region create
  def create
    account = Account.authenticate_by(email: params[:email],
                                      password: params[:password])
    return render :new, status: :unprocessable_content unless account

    start_login(account)
    #region move
    redirect_to url_from(params[:return_to]) || events_path,
                status: :see_other
    #endregion
  end
  #endregion
end
