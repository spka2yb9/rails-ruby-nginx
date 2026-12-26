# frozen_string_literal: true

class EventsController < MemberController
  def index
    events = @account.hosted_events
    #region q
    if params[:q].present?
      word = Event.sanitize_sql_like(params[:q])
      events = events.where("title LIKE ?", "%#{word}%")
    end
    #endregion
    events = events.where(kind: params[:kind]) if params[:kind].present?
    if params[:from].present?
      events = events.where(starts_at: params[:from].in_time_zone..)
    end
    if params[:to].present?
      events = events.where(starts_at: ...params[:to].in_time_zone.next_day)
    end
    @events = events.order(:starts_at)
  end
end
