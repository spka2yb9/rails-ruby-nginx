class ApplicationController < ActionController::Base
  helper_method :feature?
  before_action { @account = Account.find_by(id: request.headers["X-Member"]) }

  private

  #region feature
  def feature?(name) = ENV["FEATURE_#{name.upcase}"] == "on"
  #endregion
end
