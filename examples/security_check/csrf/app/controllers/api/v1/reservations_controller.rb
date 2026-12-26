class Api::V1::ReservationsController < ActionController::Base
  include ActionController::HttpAuthentication::Token::ControllerMethods

  before_action :authenticate
  rescue_from(ActiveRecord::RecordNotFound) { head :not_found }

  def create
    event = @client.organizer.hosted_events.find(params[:event_id])
    input = params.expect(reservation: [:email, :name])
    ticket = event.reservations.create!(account: Account.find_by!(email: input[:email]), name: input[:name])
    render json: {reservation: ticket.as_json(only: [:id, :name])}, status: :created
  end

  private

  def authenticate
    @client = authenticate_with_http_token do |token, _options|
      ApiClient.find_by(token_digest: ApiClient.digest(token))
    end
    head :unauthorized unless @client
  end
end
