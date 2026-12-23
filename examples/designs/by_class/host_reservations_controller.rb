module Host; end
class Host::ReservationsController < MemberController
  before_action :require_account

  #region create
  def create
    event = @account.hosted_events.find(params[:event_id])
    input = params.expect(reservation: [:email, :name])
    guest = Account.find_by!(email: input[:email])
    ticket = BookingIntake.call(event:, account: guest, name: input[:name],
                                source: "host")
    BookingNotice.deliver(ticket)
    redirect_to reservation_path(ticket), status: :see_other
  end
  #endregion
end
