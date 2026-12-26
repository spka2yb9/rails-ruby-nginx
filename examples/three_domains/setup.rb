# frozen_string_literal: true

# 第104章で実行する例の準備。予約アプリのデータベースに、通販サイトの在庫と、社内の経費申請のテーブルを追加する。
require_relative "../booking_app/setup"
require_relative "../boundaries/apart"
require_relative "../turns"
include ActiveSupport::Testing::TimeHelpers

ActiveRecord::Schema.define do
  create_table :products do |t|
    t.string :name, null: false
    t.integer :on_hand, null: false
    t.integer :allocated, null: false, default: 0
    t.integer :lock_version, null: false, default: 0
  end
  create_table :orders do |t|
    t.references :account, foreign_key: true, null: false
  end
  create_table :allocations do |t|
    t.references :order, foreign_key: true, null: false
    t.references :product, foreign_key: true, null: false
    t.references :account, foreign_key: true
    t.integer :quantity, null: false
    t.string :state, null: false, default: "allocated"
  end
  create_table :expense_requests do |t|
    t.references :deputy, foreign_key: {to_table: :accounts}, null: false
    t.integer :amount, null: false
    t.string :state, null: false, default: "submitted"
    t.datetime :due_at, null: false
    t.integer :lock_version, null: false, default: 0
  end
  create_table :approvals do |t|
    t.references :expense_request, foreign_key: true, null: false
    t.references :approver, foreign_key: {to_table: :accounts}, null: false
    t.string :action, null: false
    t.integer :amount, null: false
  end
  create_table :reminders do |t|
    t.references :expense_request, foreign_key: true, null: false
    t.references :account, foreign_key: true, null: false
    t.index [:expense_request_id, :account_id], unique: true
  end
  add_column :events, :lock_version, :integer, null: false, default: 0
end
ActiveRecord::Base.lease_connection.schema_cache.clear!
Event.reset_column_information

def at(month, day, hour, min = 0) = Time.zone.local(2027, month, day, hour, min)
def empty(*tables)
  tables.each do |table|
    ActiveRecord::Base.lease_connection.execute("DELETE FROM #{table}")
    ActiveRecord::Base.lease_connection.execute("ALTER TABLE #{table} AUTO_INCREMENT = 1")
  end
end
