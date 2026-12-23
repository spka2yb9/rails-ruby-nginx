# frozen_string_literal: true

#region migration
class AddOrganizationToReservations < ActiveRecord::Migration[8.1]
  def change
    add_column :reservations, :organization_id, :bigint
    add_index :events, [:organization_id, :id], unique: true
    add_foreign_key :reservations, :events,
                    column: [:organization_id, :event_id],
                    primary_key: [:organization_id, :id]
  end
end
#endregion
