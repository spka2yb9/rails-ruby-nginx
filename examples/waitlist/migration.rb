# frozen_string_literal: true

#region migration
class AddWaitlist < ActiveRecord::Migration[8.1]
  def change
    create_table :waitlist_entries do |t|
      t.references :event, foreign_key: true, null: false
      t.references :account, foreign_key: true, null: false
      t.string :name, null: false
      t.string :state, null: false, default: "waiting"
      t.datetime :offered_until
      t.timestamps
    end
    add_column :events, :waitlist_enabled, :boolean, null: false, default: false
    add_reference :outbound_messages, :waitlist_entry, foreign_key: true
    change_column_null :outbound_messages, :reservation_id, true
  end
end
#endregion

# 待っている間と案内中は、同じ人が同じイベントに2回登録できないようにする。
class AddUniqueWaitlistEntry < ActiveRecord::Migration[8.1]
  def change
    add_column :waitlist_entries, :active_account_id, :virtual, type: :bigint,
      as: "CASE WHEN state IN ('waiting', 'offered') THEN account_id END"
    add_index :waitlist_entries, [:event_id, :active_account_id], unique: true
    add_index :outbound_messages, [:waitlist_entry_id, :kind], unique: true
  end
end
