# frozen_string_literal: true

# 第39章のAPIの親クラスに、送信元のIPアドレスの確認を追加する。
class Api::V1::BaseController
  #region address
  before_action :check_address

  private def check_address
    return if @client.allowed_addresses&.include?(request.remote_ip)

    error = {code: "address_not_allowed", message: "このIPアドレスからは利用できません"}
    render json: {error:}, status: :forbidden
  end
  #endregion
end
