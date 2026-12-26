# frozen_string_literal: true

class EventsController < MemberController
  # 入力をそのまま渡す書き方
  def index
    @events = @account.hosted_events.order(params[:sort])
  end
end

class SortedController < EventsController
  #region sorts
  SORTS = {
    "soon" => { starts_at: :asc },
    "late" => { starts_at: :desc },
    "title" => { title: :asc }
  }.freeze
  #endregion

  def index
    events = @account.hosted_events
    #region order
    @events = events.order(SORTS.fetch(params[:sort], SORTS["soon"]), :id)
    #endregion
    render "events/index"
  end
end
