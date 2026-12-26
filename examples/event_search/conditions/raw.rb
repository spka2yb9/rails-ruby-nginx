# frozen_string_literal: true

class EventsController < MemberController
  before_action :require_account

  #region index
  def index
    @events = @account.hosted_events
      .where("title LIKE ?", "%#{params[:q]}%")
      .where(kind: params[:kind])
      .where(starts_at: params[:from]..params[:to])
      .order(:starts_at)
  end
  #endregion
end
