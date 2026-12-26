class ApplicationController < ActionController::Base
  before_action :require_account
  rescue_from(ActiveRecord::RecordNotFound) { head :not_found }
  attr_reader :current_account
  helper_method :current_account

  private

  def require_account
    @current_account = Login.find_by(id: session[:login_id])&.account
    head :unauthorized unless @current_account
  end
end
