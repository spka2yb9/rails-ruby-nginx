# frozen_string_literal: true

class EventsController < MemberController
  #region index
  def index
    @search = EventSearch.new(params.permit(:q, :kind, :from, :to, :vacant, :sort))
    @events = @search.results(@account.hosted_events)
  end
  #endregion
end
