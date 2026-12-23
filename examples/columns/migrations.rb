# frozen_string_literal: true

#region add
class AddLoanItemToReservations < ActiveRecord::Migration[8.1]
  def up
    execute "SET SESSION lock_wait_timeout = 5"
    execute <<~SQL
      ALTER TABLE reservations ADD COLUMN loan_item VARCHAR(20),
        ALGORITHM=INSTANT
    SQL
  end

  def down
    remove_column :reservations, :loan_item
  end
end
#endregion

# 2つの変更を1つにまとめ、後の変更が失敗する例。カラム名を間違えている。
#region two
class AddLoanItemWithIndex < ActiveRecord::Migration[8.1]
  def change
    add_column :reservations, :loan_item, :string, limit: 20
    add_index :reservations, :loan_items
  end
end
#endregion
