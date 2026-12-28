class ClubLogoutsController < ApplicationController
  skip_before_action :require_account
  skip_forgery_protection

  #region create
  def create
    claims = ClubLogin.verify_logout(params[:logout_token])
    identity = Identity.find_by(issuer: claims["iss"], subject: claims["sub"])
    Login.where(identity:).delete_all if identity
    head :ok
  rescue ClubLogin::Refused
    head :bad_request
  end
  #endregion
end
