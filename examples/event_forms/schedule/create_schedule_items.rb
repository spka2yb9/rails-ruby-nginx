# frozen_string_literal: true

#region migration
class CreateScheduleItems < ActiveRecord::Migration[8.1]
  def change
    create_table :schedule_items do |t|
      t.references :event, null: false, foreign_key: true
      t.datetime :starts_at, null: false
      t.string :title, null: false
    end
  end
end
#endregion
