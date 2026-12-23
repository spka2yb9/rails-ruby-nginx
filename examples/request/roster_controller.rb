class RosterController < MemberController
  before_action :require_account
  after_action :note_view

  def show
    event = @account.hosted_events.find(params[:event_id])
    rows = event.reservations.confirmed.order(:id).pluck(:id, :name)
    return render json: rows if params[:number].nil?

    render json: { name: Roster.new.find_name(rows, params[:number]) }
  end

  private

  def note_view
    logger.info "名簿を表示しました event=#{params[:event_id]} account=#{@account.id}"
  end
end
