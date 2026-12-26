class ApplicationController < ActionController::Base
  before_action :require_account

  private

  def current_account = Account.find_by(id: session[:account_id])

  def require_account
    redirect_to login_path unless current_account
  end
end
