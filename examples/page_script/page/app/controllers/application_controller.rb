class ApplicationController < ActionController::Base
  include Logins
  before_action :require_account

  private

  #region require
  def require_account
    @account = current_login&.account
    return if @account

    respond_to do |format|
      format.json { render json: {message: "ログインし直してください"}, status: :unauthorized }
      format.any { redirect_to login_path }
    end
  end
  #endregion
end
