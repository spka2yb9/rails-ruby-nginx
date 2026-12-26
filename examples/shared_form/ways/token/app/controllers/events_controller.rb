class EventsController < ApplicationController
  skip_before_action :require_account

  #region show
  def show
    @event = Event.find(params[:id])
    request.session_options[:skip] = true
    expires_in 0, public: true, "s-maxage": 60
  end
  #endregion
end
