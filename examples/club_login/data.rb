# frozen_string_literal: true

# テーブルと、記録に使うデータを作る。会員と団体は第92章と同じ番号にする。
require_relative "tsudoi"
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table :accounts do |t|
    t.string :email, null: false, index: {unique: true}
    t.string :password_digest, null: false
    t.text :otp_secret
    t.bigint :otp_last_step, null: false, default: 0
  end
  create_table :logins do |t|
    t.references :account, null: false, foreign_key: true
    t.datetime :expires_at, null: false
  end
  create_table :recovery_codes do |t|
    t.references :account, null: false, foreign_key: true
    t.string :digest, null: false, index: {unique: true}
    t.datetime :used_at
  end
  create_table :organizations do |t|
    t.string :name, null: false
    t.string :login_issuer
  end
  create_table :memberships do |t|
    t.references :organization, null: false, foreign_key: true
    t.references :account, null: false, foreign_key: true
    t.index [:organization_id, :account_id], unique: true
  end
  create_table :events do |t|
    t.references :organization, null: false, foreign_key: true
    t.string :title, null: false
  end
  create_table :reservations do |t|
    t.references :event, null: false, foreign_key: true
    t.string :name, null: false
    t.string :status, null: false, default: "confirmed"
  end
end
Dir[File.join(Rails.root, "db/migrate/*.rb")].each { |file| require file }
CreateIdentities.new.migrate(:up)
Rails.application.eager_load!
ActiveRecord::Base.descendants.reject(&:abstract_class?).each(&:reset_column_information)

PASSWORD = SecureRandom.hex(18)
PEOPLE = {3 => "mori", 4 => "host", 5 => "photo", 6 => "desk", 7 => "both", 8 => "left", 9 => "member"}.freeze
PEOPLE.each { |id, name| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }
[[1, "星空クラブ", [4, 6, 7]], [2, "写真クラブ", [5, 7, 8]]].each do |id, name, members|
  organization = Organization.create!(id:, name:)
  members.each { |account_id| organization.memberships.create!(account_id:) }
end
Event.create!(id: 7, organization_id: 1, title: "夜の天体観測会").reservations.create!(id: 1, name: "青木 葵")
Event.create!(id: 8, organization_id: 2, title: "写真教室").reservations.create!(id: 3, name: "森")

TSUDOI = Tsudoi.new(client_secret: Rails.configuration.x.tsudoi_secret)
CLUB = "photo"
ISSUER = ClubLogin::ISSUER

# データを、連携だけが済んだ状態に戻す。
def restore(linked: [5, 8, 9])
  Rails.cache.clear
  Login.delete_all
  Identity.delete_all
  RecoveryCode.delete_all
  Account.update_all(otp_secret: nil, otp_last_step: 0)
  Organization.update_all(login_issuer: nil)
  Membership.find_or_create_by!(organization_id: 2, account_id: 8)
  TSUDOI.reset
  {5 => "photo", 8 => "left", 9 => "member"}.each do |id, name|
    TSUDOI.add(CLUB, sub: id.to_s, email: "#{name}@example.test", password: PASSWORD)
    Identity.create!(account_id: id, issuer: ISSUER, subject: id.to_s) if linked.include?(id)
  end
end
