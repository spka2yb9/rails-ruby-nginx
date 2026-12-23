# frozen_string_literal: true

#region column
class AddConfirmedAccountIdToReservations < ActiveRecord::Migration[8.1]
  def change
    add_column :reservations, :confirmed_account_id, :virtual, type: :bigint,
      as: "CASE WHEN status = 'confirmed' THEN account_id END"
  end
end
#endregion

#region index
class AddUniqueBookingToReservations < ActiveRecord::Migration[8.1]
  def change
    add_index :reservations, [:event_id, :confirmed_account_id], unique: true
  end
end
#endregion

# 2つの変更を1つにまとめたマイグレーション。途中で失敗した後の状態を調べるために使う。
class CombinedChange < ActiveRecord::Migration[8.1]
  def change
    add_column :reservations, :confirmed_account_id, :virtual, type: :bigint,
      as: "CASE WHEN status = 'confirmed' THEN account_id END"
    add_index :reservations, [:event_id, :confirmed_account_id], unique: true
  end
end
