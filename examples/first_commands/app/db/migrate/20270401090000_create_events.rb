class CreateEvents < ActiveRecord::Migration[8.1]
  def change
    create_table :events do |t|
      t.string :title, null: false
      t.string :schedule, null: false
      t.integer :capacity, null: false
    end
  end
end
