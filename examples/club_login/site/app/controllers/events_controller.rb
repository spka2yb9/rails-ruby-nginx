class EventsController < ApplicationController
  def index
    @events = Event.where(organization: @account.organizations).order(:id)
  end
end
