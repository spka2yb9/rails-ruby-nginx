class Host::BaseController < ApplicationController
  before_action :set_organization
  before_action :require_club_login

  private

  #region set_organization
  def set_organization
    @organization = @account.organizations.find(params[:organization_id])
  end
  #endregion

  #region require_club_login
  def require_club_login
    issuer = @organization.login_issuer
    return if issuer.nil? || @login.identity&.issuer == issuer

    redirect_to login_path, alert: "クラブのアカウントでログインしてください。"
  end
  #endregion
end
