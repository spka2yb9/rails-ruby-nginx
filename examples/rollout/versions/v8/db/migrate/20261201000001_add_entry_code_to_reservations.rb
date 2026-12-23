class AddEntryCodeToReservations < ActiveRecord::Migration[8.1]
  def change
    up_only { execute "SET lock_wait_timeout = 5" }
    add_column :reservations, :entry_code, :string
  end
end
