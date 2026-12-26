#region tokens
class CsrfTokensController < ApplicationController
  skip_before_action :require_account

  def show
    no_store
    render json: {token: form_authenticity_token}
  end
end
#endregion
