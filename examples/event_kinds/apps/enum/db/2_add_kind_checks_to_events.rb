# frozen_string_literal: true

#region migration
class AddKindChecksToEvents < ActiveRecord::Migration[8.1]
  def change
    add_check_constraint :events, "kind IN ('venue', 'online')", name: "events_kind"
    add_check_constraint(
      :events,
      "kind <> 'venue' OR (place IS NOT NULL AND rain_contact IS NOT NULL)",
      name: "events_venue"
    )
    add_check_constraint(
      :events,
      "kind <> 'online' OR (join_url IS NOT NULL AND recording_until IS NOT NULL)",
      name: "events_online"
    )
  end
end
#endregion
