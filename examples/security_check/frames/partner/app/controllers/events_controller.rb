class EventsController < ApplicationController
  skip_before_action :require_account
  #region frame
  content_security_policy(only: :show) do |policy|
    policy.frame_ancestors :self, "https://kouza.example.org"
  end
  #endregion

  def index
    @events = Event.order(:id)
  end

  def show
    @event = Event.find(params[:id])
  end
end
