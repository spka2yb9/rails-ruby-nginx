class LoginsController < ApplicationController
  skip_before_action :require_account

  def new; end

  def create
    account = Account.authenticate_by(email: params[:email],
                                      password: params[:password])
    return render :new, status: :unprocessable_content unless account

    start_login(account)
    #region move
    path = params[:return_to].to_s
    path = events_path unless path.start_with?("/")
    redirect_to path, allow_other_host: true, status: :see_other
    #endregion
  end
end
