class AddCalledOffAtToEvents < ActiveRecord::Migration[8.1]
  def change
    add_column :events, :called_off_at, :datetime
  end
end
