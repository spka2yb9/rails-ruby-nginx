# frozen_string_literal: true

#region migration
class CreateGuideAssignments < ActiveRecord::Migration[8.1]
  def change
    create_table :guides do |t|
      t.string :name, null: false
      t.string :specialty, null: false
      t.string :email, null: false, index: { unique: true }
    end

    create_table :guide_assignments do |t|
      t.references :event, null: false, foreign_key: true, index: false
      t.references :guide, null: false, foreign_key: true
      t.string :role, null: false, default: "assistant"
      t.integer :position, null: false, default: 0
      t.index [:event_id, :guide_id], unique: true
    end
  end
end
#endregion
