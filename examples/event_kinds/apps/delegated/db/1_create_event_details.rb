# frozen_string_literal: true

#region migration
class CreateEventDetails < ActiveRecord::Migration[8.1]
  def change
    create_table :venue_details do |t|
      t.string :place, null: false
      t.string :rain_contact, null: false
    end

    create_table :stream_details do |t|
      t.string :join_url, null: false
      t.date :recording_until, null: false
    end

    add_reference :events, :detail, polymorphic: true, null: false, index: { unique: true }
    add_check_constraint :events, "detail_type IN ('VenueDetail', 'StreamDetail')",
                         name: "events_detail_type"
  end
end
#endregion
