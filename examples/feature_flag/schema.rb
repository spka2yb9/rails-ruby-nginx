# frozen_string_literal: true

# テーブルを作り、会員100人とイベントを追加する。会員IDは、1 伊藤、2 青木 葵、3 森、4 主催者。
require_relative "boot"
ActiveRecord::Schema.verbose = ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table(:accounts) { |t| t.string :email, null: false }
  create_table :events do |t|
    t.string :title, null: false
    t.integer :capacity, null: false
    t.references :organizer, null: false, foreign_key: {to_table: :accounts}
  end
  create_table :reservations do |t|
    t.references :event, null: false, foreign_key: true
    t.references :account, null: false, foreign_key: true
    t.string :name, null: false
    t.string :source, null: false, default: "web"
    t.string :status, null: false, default: "confirmed"
    t.boolean :car_visit, null: false, default: false
  end
end
load Dir["#{Rails.root}/db/migrate/*_create_features.rb"].first
CreateFeatures.new.migrate(:up)
Account.insert_all!((1..100).map { |id| {id:, email: "guest#{id}@example.test"} })
Event.create!(id: 7, title: "夜の天体観測会", capacity: 30, organizer_id: 4)
