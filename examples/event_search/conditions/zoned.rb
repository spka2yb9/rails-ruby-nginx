# frozen_string_literal: true

class EventsController < MemberController
  def index
    events = @account.hosted_events
    events = events.where("title LIKE ?", "%#{params[:q]}%") if params[:q].present?
    events = events.where(kind: params[:kind]) if params[:kind].present?
    #region dates
    if params[:from].present?
      events = events.where(starts_at: params[:from].in_time_zone..)
    end
    if params[:to].present?
      events = events.where(starts_at: ...params[:to].in_time_zone.next_day)
    end
    #endregion
    @events = events.order(:starts_at)
  end
end
