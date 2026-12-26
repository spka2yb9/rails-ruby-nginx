class Host::SurveysController < ApplicationController
  before_action :set_event

  def show
    @answers = @event.survey_answers.order(:id)
  end

  def create
    SendSurveysJob.perform_later(@event)
    redirect_to host_event_roster_path(@event)
  end

  private

  def set_event
    @event = Event.find(params[:event_id])
  end
end
