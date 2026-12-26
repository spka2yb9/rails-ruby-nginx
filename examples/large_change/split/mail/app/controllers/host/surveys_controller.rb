class Host::SurveysController < ApplicationController
  before_action :set_event

  def create
    SendSurveysJob.perform_later(@event)
    redirect_to host_event_roster_path(@event)
  end

  private

  def set_event
    @event = current_account.hosted_events.find(params[:event_id])
  end
end
