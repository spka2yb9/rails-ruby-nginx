# frozen_string_literal: true

class EventsController < MemberController
  before_action :require_account
  before_action { @event = @account.hosted_events.find(params[:id]) }

  #region edit
  def edit
    @event.schedule_items.build
  end
  #endregion

  #region update
  def update
    if @event.update(event_params)
      redirect_to @event, status: :see_other
    else
      render :edit, status: 422
    end
  end
  #endregion

  private

  #region params
  def event_params
    params.expect(
      event: [:title, schedule_items_attributes: [[:id, :starts_at, :title, :_destroy]]]
    )
  end
  #endregion
end
