class ReservationsController < MemberController
  before_action :require_account

  def show
    @ticket = @account.reservations.find(params[:id])
    skip_authorization
  end

  #region actions
  def roster
    @event = policy_scope(Event).find(params[:event_id])
    authorize @event
    @tickets = @event.reservations.confirmed.order(:id)
  end

  def update
    ticket = policy_scope(Reservation).find(params[:id])
    authorize ticket
    input = params.expect(reservation: [:name])
    ticket.change!(actor: @account, action: "renamed", name: input[:name])
    head 204
  end
  #endregion

  def edit
    @ticket = policy_scope(Reservation).find(params[:id])
    authorize @ticket
  end

  #region check_in
  # 来た人を受付済みにする。検索範囲の制限と authorize を書き忘れている
  def check_in
    Reservation.find(params[:id]).update!(arrived_at: Time.current)
    head 204
  end
  #endregion
end
