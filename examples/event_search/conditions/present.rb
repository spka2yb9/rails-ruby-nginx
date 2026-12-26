# frozen_string_literal: true

class EventsController < MemberController
  #region index
  def index
    events = @account.hosted_events
    events = events.where("title LIKE ?", "%#{params[:q]}%") if params[:q].present?
    events = events.where(kind: params[:kind]) if params[:kind].present?
    events = events.where(starts_at: params[:from]..) if params[:from].present?
    events = events.where(starts_at: ..params[:to]) if params[:to].present?
    @events = events.order(:starts_at)
  end
  #endregion
end
