# frozen_string_literal: true

# 記録用のテストの準備。リポジトリの app/models だけを、記録用のMySQLにつないで読み込む。
require "active_record"
require "active_support/testing/time_helpers"
require "mysql2"

Time.zone = "Tokyo"
ActiveRecord::Base.establish_connection(
  adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")),
  username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"
)
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table(:events, if_not_exists: true) { |t| t.datetime :closes_at, null: false }
  create_table(:reservations, if_not_exists: true) do |t|
    t.references :event, null: false
    t.string :name, null: false
    t.string :status, null: false, default: "confirmed"
    t.timestamps
  end
end

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end
Dir["app/models/*.rb"].sort.each { |file| require File.expand_path(file) }

RSpec.configure do |config|
  config.include ActiveSupport::Testing::TimeHelpers
  config.backtrace_exclusion_patterns << %r{merge/support}
  # どのテストも、イベントID 7に予約番号1と2がある状態から始め、終わったら元に戻す。
  config.around do |example|
    ActiveRecord::Base.transaction(joinable: false) do
      Event.create!(id: 7, closes_at: Time.zone.local(2027, 8, 20, 18))
      ["青木 葵", "伊藤"].each.with_index(1) do |name, id|
        Reservation.insert!({id:, event_id: 7, name:, created_at: "2026-01-01", updated_at: "2026-01-01"})
      end
      example.run
      raise ActiveRecord::Rollback
    end
  end
end
