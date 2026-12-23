class CreateEvents < ActiveRecord::Migration[8.1]
  def change
    create_table :events do |t|
      t.string :name, null: false
    end
    create_table :reservations do |t|
      t.references :event, null: false, foreign_key: true
      t.string :name, null: false
      t.string :status, null: false, default: "confirmed"
    end
  end
end
