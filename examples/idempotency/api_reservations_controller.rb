# frozen_string_literal: true

# 第49章のAPIのうち、この章で使う部分だけを書いたもの。
module Api; module V1; end; end
class Api::V1::ReservationsController < ActionController::API
  include ActionController::HttpAuthentication::Token::ControllerMethods
  before_action { @client = authenticate_with_http_token { |t, _| ApiClient.find_by(token_digest: ApiClient.digest(t)) } or head 401 }

  #region create
  def create
    event = @client.organizer.hosted_events.find(params[:event_id])
    input = params.expect(reservation: [:email, :name])
    guest = Account.find_by(email: input[:email])
    return refuse(422, "no_account") unless guest

    key = request.headers["Idempotency-Key"]
    return render_reservation(book(event, guest, input)) unless key

    row = RequestKey.once(client: @client, key:, content: [event.id, input.to_h]) do
      book(event, guest, input)
    end
    render_reservation(row.reservation, status: row.status)
  end
  #endregion

  #region reused
  rescue_from RequestKey::Reused do
    render json: {error: {code: "key_reused", message: "このキーは別の内容で使われています"}},
           status: 422
  end
  #endregion
  rescue_from Reservation::Conflict do
    event = Event.find(params[:event_id])
    code = event.reservations.confirmed.count < event.capacity ? "already_booked" : "full"
    render json: {error: {code:, message: code == "full" ? "満席です" : "この人はすでに予約しています"}}, status: 409
  end

  private

  def refuse(status, code) = render(json: {error: {code:, message: "このメールアドレスの会員がいません"}}, status:)

  def book(event, account, input) = BookingIntake.call(event:, account:, name: input[:name], source: "api")

  def render_reservation(reservation, status: 201)
    render json: {reservation: reservation.as_json(only: [:id, :event_id, :name, :status])}, status:
  end
end
