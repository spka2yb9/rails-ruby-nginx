# frozen_string_literal: true

class AddTypeChecksToEvents < ActiveRecord::Migration[8.1]
  def change
    add_check_constraint :events, "type IN ('VenueEvent', 'OnlineEvent')", name: "events_type"
    add_check_constraint(
      :events,
      "type <> 'VenueEvent' OR (place IS NOT NULL AND rain_contact IS NOT NULL)",
      name: "events_venue"
    )
    add_check_constraint(
      :events,
      "type <> 'OnlineEvent' OR (join_url IS NOT NULL AND recording_until IS NOT NULL)",
      name: "events_online"
    )
  end
end
