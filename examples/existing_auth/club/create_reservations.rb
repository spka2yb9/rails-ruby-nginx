class CreateReservations < ActiveRecord::Migration[8.1]
  def change
    add_column :users, :withdrawn_at, :datetime

    create_table :reservations do |t|
      t.references :user, null: false, foreign_key: true
      t.string :name, null: false
    end
  end
end
