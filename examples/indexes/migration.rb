# frozen_string_literal: true

#region add
class AddImportedIndexToReservations < ActiveRecord::Migration[8.1]
  def change
    add_index :reservations, [:source, :created_at], algorithm: :inplace
  end
end
#endregion

#region hide
class HideEventIndexOnReservations < ActiveRecord::Migration[8.1]
  def up = disable_index(:reservations, :index_reservations_on_event_id)
  def down = enable_index(:reservations, :index_reservations_on_event_id)
end
#endregion
