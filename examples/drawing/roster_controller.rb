class RosterController < MemberController
  before_action :require_account

  def show
    @event = @account.hosted_events.find(params[:event_id])
    @reservations = @event.reservations.confirmed.order(:id)
  end
end
