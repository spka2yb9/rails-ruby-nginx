class ApplicationController < ActionController::Base
  #region landing
  def after_sign_in_path_for(resource)
    stored_location_for(resource) || reservations_path
  end
  #endregion

  #region name
  before_action :permit_name, if: :devise_controller?

  private

  def permit_name
    devise_parameter_sanitizer.permit(:sign_up, keys: [:name])
  end
  #endregion
end
