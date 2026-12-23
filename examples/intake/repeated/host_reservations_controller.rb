module Host; end
class Host::ReservationsController < MemberController
  before_action :require_account

  #region create
  def create
    event = @account.hosted_events.find(params[:event_id])
    input = params.expect(reservation: [:email, :name])
    guest = Account.find_by!(email: input[:email])
    ticket = event.with_lock do
      raise Reservation::Closed, "closed" unless event.open_for_changes?
      confirmed = event.reservations.confirmed
      raise Reservation::Conflict, "already_booked" if confirmed.exists?(account: guest)
      raise Reservation::Conflict, "full" if confirmed.count >= event.capacity

      event.reservations.create!(account: guest, name: input[:name], source: "host")
           .tap { |t| t.changes_log.create!(action: "booked", actor: @account) }
    end
    redirect_to reservation_path(ticket), status: :see_other
  end
  #endregion
end
