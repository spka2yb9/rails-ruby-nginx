class LoginsController < ApplicationController
  skip_before_action :require_account

  def new; end

  #region create
  def create
    account = Account.authenticate_by(email: params[:email],
                                      password: params[:password])
    return render :new, status: :unprocessable_content unless account

    start_login(account)
    #region move
    redirect_to params[:return_to] || events_path,
                allow_other_host: true, status: :see_other
    #endregion
  end
  #endregion
end
