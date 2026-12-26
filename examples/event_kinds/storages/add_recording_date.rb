# frozen_string_literal: true

#region migration
class AddRecordingDateToEvents < ActiveRecord::Migration[8.1]
  def change
    add_column :events, :recording_date, :virtual, type: :date,
               as: "CAST(details->>'$.recording_until' AS DATE)"
    add_index :events, :recording_date
  end
end
#endregion
