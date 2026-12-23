module Api; module V1; end; end
class Api::V1::BaseController < ActionController::API
  include ActionController::HttpAuthentication::Token::ControllerMethods

  #region authenticate
  before_action :authenticate

  private def authenticate
    @client = authenticate_with_http_token do |token, _options|
      ApiClient.find_by(token_digest: ApiClient.digest(token))
    end
    return if @client
    response.headers["WWW-Authenticate"] = "Bearer"
    refuse(401, "unauthorized")
  end
  #endregion

  #region errors
  MESSAGES = {
    "unauthorized" => "トークンを確認してください",
    "not_found" => "イベントが見つかりません",
    "no_account" => "このメールアドレスの会員がいません",
    "blank_name" => "名前を入力してください",
    "closed" => "受付は終了しました",
    "paused" => "受付を停止しています",
    "already_booked" => "この会員はすでに予約しています",
    "full" => "満席です",
    "too_many_requests" => "しばらく待ってから再送してください"
  }.freeze

  rescue_from(ActiveRecord::RecordNotFound) { refuse(404, "not_found") }
  rescue_from(ActiveRecord::RecordInvalid) { refuse(422, "blank_name") }
  rescue_from(Reservation::Closed, Reservation::Conflict) { |e| refuse(409, e.message) }

  private def refuse(status, code)
    render json: {error: {code:, message: MESSAGES.fetch(code)}}, status:
  end
  #endregion
end
