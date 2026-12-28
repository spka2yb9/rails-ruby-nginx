class ApplicationController < ActionController::Base
  before_action :require_account
  rescue_from(ActiveRecord::RecordNotFound) { head :not_found }

  private

  #region require
  def require_account
    @account = current_login&.account
    return if @account

    back = request.fullpath if request.get?
    redirect_to login_path(return_to: back)
  end
  #endregion

  def current_login
    Login.where("expires_at > ?", Time.current).find_by(id: session[:login_id])
  end

  def start_login(account)
    reset_session
    session[:login_id] = account.logins.create!(expires_at: 2.hours.from_now).id
  end
end
