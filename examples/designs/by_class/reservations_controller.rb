class ReservationsController < MemberController
  before_action :require_account

  #region create
  def create
    event = Event.find(params[:event_id])
    input = params.expect(reservation: [:name])
    ticket = BookingIntake.call(event:, account: @account, name: input[:name],
                                source: "web")
    BookingNotice.deliver(ticket)
    redirect_to reservation_path(ticket), status: :see_other
  end
  #endregion
end
