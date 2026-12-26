# 第49章のAPIを、データベースなしで動かすための短い代わり。
class Api::V1::ReservationsController < ActionController::API
  include ActionController::HttpAuthentication::Token::ControllerMethods

  before_action do
    head :unauthorized unless authenticate_with_http_token { |token, _| token == "SAMPLE-TOKEN" }
  end

  def create
    event = Event.find(params[:event_id])
    name = params.expect(reservation: [:email, :name])[:name]
    ticket = BookingIntake.call(event:, account: nil, name:, source: "api")
    render json: {reservation: {id: ticket.id, event_id: event.id, name: ticket.name, status: "confirmed"}},
           status: :created
  end
end
