class ApplicationController < ActionController::Base
  include Logins
  before_action :require_account

  private

  #region require
  def require_account
    redirect_to login_path unless current_account
  end
  #endregion
end
