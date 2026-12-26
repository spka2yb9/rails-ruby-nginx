class RemoveScheduleFromEvents < ActiveRecord::Migration[8.1]
  def change
    change_column_null :events, :starts_at, false
    change_column_null :events, :ends_at, false
    remove_column :events, :schedule, :string
  end
end
