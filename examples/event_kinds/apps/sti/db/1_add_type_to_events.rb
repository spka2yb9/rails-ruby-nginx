# frozen_string_literal: true

class AddTypeToEvents < ActiveRecord::Migration[8.1]
  def change
    add_column :events, :type, :string, null: false, default: "VenueEvent"
    add_column :events, :place, :string
    add_column :events, :rain_contact, :string
    add_column :events, :join_url, :string
    add_column :events, :recording_until, :date
  end
end
