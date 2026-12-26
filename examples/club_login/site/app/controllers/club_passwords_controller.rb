class ClubPasswordsController < ApplicationController
  skip_before_action :require_account

  def new; end

  #region create
  def create
    claims = ClubLogin.check_password(params[:email], params[:password])
    identity = Identity.find_by!(issuer: claims["iss"], subject: claims["sub"])
    start_login(identity.account, identity:)
    redirect_to events_path, status: :see_other
  end
  #endregion
end
