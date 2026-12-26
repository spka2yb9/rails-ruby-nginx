class ApplicationController < ActionController::Base
  include Logins
  before_action :require_account

  private

  #region require
  def require_account
    return if current_account

    respond_to do |format|
      format.html { redirect_to login_path }
      format.json { render json: {message: "ログインし直してください"}, status: :unauthorized }
    end
  end
  #endregion
end
