# frozen_string_literal: true

class ReservationsController < ApplicationController
  def create
    event = Event.find(params[:event_id])
    ticket = BookingIntake.call(event:, account: @account, name: params.expect(:name), source: "web")
    redirect_to "/reservations/#{ticket.id}", status: :see_other
  end
end

class RostersController < ApplicationController
  #region roster
  def show
    @event = @account.hosted_events.find(params[:event_id])
    @tickets = @event.reservations.confirmed.order(:id).load
    @marks = ActiveSupport::Notifications.instrument("mark_names.roster") do
      RosterMarks.new(@tickets).marks
    end
  end
  #endregion
end
