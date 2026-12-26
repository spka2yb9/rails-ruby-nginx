# frozen_string_literal: true

# テーブルと、記録に使うデータを作る。パスワードとトークンは record.sh が毎回作る値で、記録には残さない。
require_relative "boot"
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table :accounts do |t|
    t.string :email, null: false, index: {unique: true}
    t.string :password_digest, null: false
  end
  create_table :logins do |t|
    t.references :account, null: false
    t.datetime :expires_at, null: false
  end
  create_table :events do |t|
    t.references :organizer, null: false
    t.string :title, null: false
    t.integer :capacity, null: false
    t.binary :photo
  end
  create_table :reservations do |t|
    t.references :event, null: false
    t.references :account, null: false
    t.string :name, null: false
  end
  create_table :roster_imports do |t|
    t.references :event, null: false
  end
  create_table :roster_import_rows do |t|
    t.references :roster_import, null: false
    t.integer :line, null: false
    t.string :email, null: false
    t.string :name, null: false
    t.string :state, null: false, default: "booked"
  end
  create_table :api_clients do |t|
    t.references :organizer, null: false
    t.string :token_digest, null: false
  end
end
Rails.application.eager_load!
ActiveRecord::Base.descendants.reject(&:abstract_class?).each(&:reset_column_information)

{1 => "ito", 2 => "aoki", 3 => "mori", 4 => "host", 5 => "other"}
  .each { |id, name| Account.create!(id:, email: "#{name}@example.test", password: ENV.fetch("LAB_LOGIN")) }
stars = Event.create!(id: 7, organizer_id: 4, title: "夜の天体観測会", capacity: 3)
photo = Event.create!(id: 8, organizer_id: 5, title: "写真教室", capacity: 8)
stars.reservations.create!(id: 1, account_id: 2, name: "青木 葵")
stars.reservations.create!(id: 2, account_id: 1, name: "伊藤")
# 申し込みの名前の欄に、HTMLを入力した人がいる。
stars.reservations.create!(id: 3, account_id: 5, name: %(<img src="x" onerror="document.title = '書き換えられた'">))
import = photo.roster_imports.create!(id: 1)
%w[高橋 小林 森 伊藤 青木].each.with_index(2) do |name, line|
  import.rows.create!(line:, name:, email: "guest#{line - 1}@example.test")
end
ApiClient.create!(organizer_id: 4, token_digest: ApiClient.digest(ENV.fetch("LAB_TOKEN")))
