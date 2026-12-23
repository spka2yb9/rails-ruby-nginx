# frozen_string_literal: true

# 第15章までのアプリに、仮予約の期限と申し込みの日時を加える。
require_relative "../member_setup"
ActiveRecord::Schema.define do
  add_column :reservations, :held_until, :datetime
  add_column :reservations, :created_at, :datetime, null: false
end
Reservation.reset_column_information
Account.insert_all!((1..4).map { |id| {id:, email: "guest#{id}@example.test", password_digest: "-"} })
VERSIONS = {ruby: RUBY_VERSION, rails: Rails.version, rspec: RSpec::Core::Version::STRING,
            mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()")}.freeze
