# frozen_string_literal: true

# 空のデータベースにテーブルを作成し、テストごとに予約を初期状態に戻す。
require_relative "boot"
require_relative "smtp_server"

abort "実行記録を作るときは、空のデータベースを使ってください" unless ActiveRecord::Base.lease_connection.tables.empty?
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table(:accounts) { |t| t.string :email, null: false, index: {unique: true}; t.string :password_digest, null: false }
  create_table(:logins) { |t| t.references :account, foreign_key: true, null: false; t.datetime :expires_at, null: false }
  create_table :events do |t|
    t.references :organizer, foreign_key: {to_table: :accounts}, null: false
    t.string :title
    t.datetime :starts_at
    t.datetime :closes_at, null: false
    t.integer :capacity, null: false
  end
  create_table :reservations do |t|
    t.references :event, foreign_key: true, null: false
    t.references :account, foreign_key: true, null: false
    t.string :name, null: false
    t.string :status, null: false, default: "confirmed"
  end
  create_table :booking_changes do |t|
    t.references :reservation, foreign_key: true, null: false
    t.references :actor, foreign_key: {to_table: :accounts}, null: false
    t.string :action, null: false
    t.timestamps
  end
end

ACCOUNTS = %w[ito aoki mori host].freeze
PASSWORD_DIGEST = BCrypt::Password.create(SecureRandom.hex(20), cost: 4)
def prepare_booking(capacity: 3)
  [BookingChange, Reservation, Event, Login, Account].each(&:delete_all)
  ACCOUNTS.each.with_index(1) { |name, id| Account.create!(id:, email: "#{name}@example.test", password_digest: PASSWORD_DIGEST) }
  Event.create!(id: 7, title: "夜の天体観測会", capacity:, organizer_id: 4,
                starts_at: Time.utc(2027, 8, 21, 10), closes_at: Time.utc(2027, 8, 20, 9))
  [Reservation, BookingChange].each { |m| m.lease_connection.execute("ALTER TABLE #{m.table_name} AUTO_INCREMENT = 1") }
end
