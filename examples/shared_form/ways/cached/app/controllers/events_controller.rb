class EventsController < ApplicationController
  skip_before_action :require_account

  def show
    @event = Event.find(params[:id])
    expires_in 0, public: true, "s-maxage": 60
  end
end
