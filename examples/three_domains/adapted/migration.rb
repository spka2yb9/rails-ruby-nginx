class UseRequestKeyForOrders < ActiveRecord::Migration[8.1]
  def change
    add_column :orders, :request_key, :string, null: false
    remove_index :allocations, [:product_id, :account_id], unique: true
    add_index :orders, [:account_id, :request_key], unique: true
  end
end
