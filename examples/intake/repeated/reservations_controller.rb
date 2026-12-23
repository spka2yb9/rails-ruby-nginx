class ReservationsController < MemberController
  before_action :require_account

  #region create
  def create
    event = Event.find(params[:event_id])
    input = params.expect(reservation: [:name])
    ticket = event.reserve!(@account, input[:name])
    redirect_to reservation_path(ticket), status: :see_other
  end
  #endregion
end
