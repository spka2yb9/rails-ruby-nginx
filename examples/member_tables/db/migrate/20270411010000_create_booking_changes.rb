class CreateBookingChanges < ActiveRecord::Migration[8.1]
  def change
    create_table :booking_changes do |t|
      t.references :reservation, null: false, foreign_key: true
      t.references :actor, null: false, foreign_key: {to_table: :accounts}
      t.string :action, null: false
      t.timestamps
    end
  end
end
