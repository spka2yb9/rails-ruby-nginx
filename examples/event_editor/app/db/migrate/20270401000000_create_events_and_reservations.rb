# 第6・9・10章で作ったテーブル。
class CreateEventsAndReservations < ActiveRecord::Migration[8.1]
  def change
    create_table :events do |t|
      t.string :title, null: false
      t.string :schedule, null: false
      t.integer :capacity, null: false
    end
    create_table :reservations do |t|
      t.references :event, null: false, foreign_key: true
      t.string :name, null: false
      t.string :note
    end
  end
end
