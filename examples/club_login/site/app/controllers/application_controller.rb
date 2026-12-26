class ApplicationController < ActionController::Base
  before_action :require_account
  rescue_from(ActiveRecord::RecordNotFound) { head :not_found }

  private

  def require_account
    @login = current_login
    @account = @login&.account
    redirect_to login_path unless @account
  end

  def current_login
    Login.where("expires_at > ?", Time.current).find_by(id: session[:login_id])
  end

  #region start_login
  def start_login(account, identity: nil)
    current_login&.destroy!
    reset_session
    period = identity ? 15.minutes : 2.hours
    login = account.logins.create!(identity:, expires_at: period.from_now)
    session[:login_id] = login.id
  end
  #endregion
end
