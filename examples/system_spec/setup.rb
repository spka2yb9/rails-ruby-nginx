# 空のデータベースに、第52章の「システムスペック」で使うテーブルを作る。
ENV["RAILS_ENV"] = "test"
require_relative "project/config/environment"
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table(:accounts) { |t| t.string :email, null: false }
  create_table(:events) { |t| t.integer :capacity, null: false }
  create_table :reservations do |t|
    t.references :event, null: false, foreign_key: true
    t.references :account, null: false, foreign_key: true
    t.string :name, null: false
  end
end
