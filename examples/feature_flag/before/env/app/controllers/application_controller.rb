class ApplicationController < ActionController::Base
  helper_method :feature?

  private

  #region feature
  def feature?(name) = ENV["FEATURE_#{name.upcase}"] == "on"
  #endregion

  def current_account = @current_account ||= Account.find(request.headers["X-Member"])
end
