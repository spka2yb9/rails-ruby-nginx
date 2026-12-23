require_relative "roster"

class RosterController < MemberController
  before_action :require_account

  def show
    event = @account.hosted_events.find(params[:event_id])
    number = params[:number]
    rows = event.reservations.confirmed.order(:id).pluck(:id, :name)
    return render json: rows if number.nil?

    name = directory.find_name(rows, number)
    return head :not_found if name.nil?
    render json: { name: name }
  end

  private

  def directory
    Roster.new
  end
end

class FixedRosterController < RosterController
  private

  def directory
    FixedRoster.new
  end
end
