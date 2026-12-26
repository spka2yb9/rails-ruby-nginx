class ApplicationController < ActionController::Base
  before_action :require_account
  rescue_from(ActiveRecord::RecordNotFound) { head 404 }

  private

  def current_login
    Login.where("expires_at > ?", Time.current).find_by(id: session[:login_id])
  end

  def require_account
    @account = current_login&.account
    head 401 unless @account
  end
end
