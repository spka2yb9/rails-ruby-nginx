# frozen_string_literal: true

#region migration
class CreateEventDetails < ActiveRecord::Migration[8.1]
  def change
    create_table :venue_details do |t|
      t.references :event, null: false, foreign_key: true, index: { unique: true }
      t.string :place, null: false
      t.string :rain_contact, null: false
    end

    create_table :stream_details do |t|
      t.references :event, null: false, foreign_key: true, index: { unique: true }
      t.string :join_url, null: false
      t.date :recording_until, null: false
    end
  end
end
#endregion
