# frozen_string_literal: true

module Types
  class Reservation < GraphQL::Schema::Object
    field :id, ID, null: false
    field :name, String, null: false
    field :event, "Types::Event", null: false
  end

  #region event
  class Event < GraphQL::Schema::Object
    field :title, String, null: false
    field :starts_at, GraphQL::Types::ISO8601DateTime, null: false
    field :reservations, [Types::Reservation], null: false

    def reservations
      object.reservations.confirmed.order(:id)
    end
  end
  #endregion

  #region query
  class Query < GraphQL::Schema::Object
    field :events, [Types::Event], null: false

    def events
      context[:organizer].hosted_events.order(:id)
    end
  end
  #endregion
end

#region schema
class HostSchema < GraphQL::Schema
  query Types::Query
  use GraphQL::Dataloader
  max_depth 5
  max_complexity 100
end
#endregion
