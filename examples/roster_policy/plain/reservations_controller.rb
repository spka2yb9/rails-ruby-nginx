# 条件を、操作ごとのメソッドにまとめたコード。
class ReservationsController < MemberController
  before_action :require_account

  def show
    @ticket = @account.reservations.find(params[:id])
  end

  def roster
    @event = Event.find(params[:event_id])
    return head 404 unless EventPolicy.new(@account, @event).roster?

    @tickets = @event.reservations.confirmed.order(:id)
  end

  def edit
    @ticket = Reservation.find(params[:id])
    head 404 unless ReservationPolicy.new(@account, @ticket).update?
  end

  #region update
  def update
    ticket = Reservation.find(params[:id])
    return head 404 unless ReservationPolicy.new(@account, ticket).update?

    input = params.expect(reservation: [:name])
    ticket.change!(actor: @account, action: "renamed", name: input[:name])
    head 204
  end
  #endregion
end
