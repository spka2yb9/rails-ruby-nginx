class ApplicationController < ActionController::Base
  include Logins
  before_action :require_account

  private

  #region require
  def require_account
    @account = current_login&.account
    redirect_to login_path unless @account
  end
  #endregion
end
