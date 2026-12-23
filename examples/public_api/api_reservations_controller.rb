class Api::V1::ReservationsController < Api::V1::BaseController
  #region create
  def create
    event = @client.organizer.hosted_events.find(params[:event_id])
    input = params.expect(reservation: [:email, :name])
    guest = Account.find_by(email: input[:email])
    return refuse(422, "no_account") unless guest

    ticket = BookingIntake.call(event:, account: guest, name: input[:name],
                                source: "api")
    render json: {reservation: ticket.as_json(only: [:id, :event_id, :name, :status])},
           status: :created
  end
  #endregion
end
