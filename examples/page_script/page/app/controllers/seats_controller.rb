class SeatsController < ApplicationController
  #region show
  skip_before_action :require_account

  def show
    event = Event.find(params[:event_id])
    render json: {seats_left: event.seats_left}
  end
  #endregion
end
