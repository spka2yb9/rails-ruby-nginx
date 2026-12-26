ActiveRecord::Schema[8.1].define do
  create_table :events, force: true do |t|
    t.string :name, null: false
    t.datetime :starts_at, null: false
    t.integer :capacity, null: false, default: 3
  end
  create_table :reservations, force: true do |t|
    t.bigint :event_id, null: false
    t.string :name, null: false
  end
end
