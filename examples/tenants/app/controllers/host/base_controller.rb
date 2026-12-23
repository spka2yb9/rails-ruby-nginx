class Host::BaseController < MemberController
  #region organization
  before_action :require_account, :require_organization

  private

  def require_organization
    @organization = @account.organizations.find(params[:organization_id])
  end
  #endregion
end
