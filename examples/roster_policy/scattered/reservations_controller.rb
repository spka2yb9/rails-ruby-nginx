# 条件を、名簿のビュー、edit、update のそれぞれに書いたコード。
class ReservationsController < MemberController
  before_action :require_account

  def show
    @ticket = @account.reservations.find(params[:id])
  end

  def roster
    @event = Event.find(params[:event_id])
    return head 404 unless @account.manages?(@event)

    @tickets = @event.reservations.confirmed.order(:id)
  end

  def edit
    @ticket = Reservation.find(params[:id])
    head 404 unless @ticket.account == @account || @account.manages?(@ticket.event)
  end

  #region update
  def update
    ticket = Reservation.find(params[:id])
    unless ticket.account == @account || @account.manages?(ticket.event)
      return head 404
    end

    input = params.expect(reservation: [:name])
    ticket.change!(actor: @account, action: "renamed", name: input[:name])
    head 204
  end
  #endregion
end
