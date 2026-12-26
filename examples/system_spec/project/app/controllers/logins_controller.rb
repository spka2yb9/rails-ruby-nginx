class LoginsController < ApplicationController
  skip_before_action :require_account

  def new
  end

  def create
    session[:account_id] = Account.find_by!(email: params.expect(:email)).id
    redirect_to login_path, notice: "ログインしました", status: :see_other
  end
end
