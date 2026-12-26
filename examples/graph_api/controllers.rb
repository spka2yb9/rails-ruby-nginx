# frozen_string_literal: true

module Api::V1::Host; end

class Api::V1::Host::EventsController < Api::V1::BaseController
  def index
    render json: @client.organizer.hosted_events.order(:id).as_json(except: :organizer_id)
  end

  #region screen
  def summary
    events = @client.organizer.hosted_events.order(:id).to_a
    names = Reservation.confirmed.where(event: events).order(:id).group_by(&:event_id)
    render json: events.map { |event|
      {title: event.title, names: names.fetch(event.id, []).map(&:name)}
    }
  end
  #endregion
end

class Api::V1::Host::ReservationsController < Api::V1::BaseController
  def index
    event = @client.organizer.hosted_events.find(params[:event_id])
    render json: event.reservations.confirmed.order(:id).as_json(except: :note)
  end
end

#region graphql
class GraphqlController < Api::V1::BaseController
  def execute
    result = HostSchema.execute(params[:query], context: {organizer: @client.organizer})
    render json: result
  end
end
#endregion
