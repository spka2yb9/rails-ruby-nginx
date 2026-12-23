# frozen_string_literal: true

# no_database.rb のアプリに、使い捨てのMySQLに接続する設定と、2つのテーブルを追加する。
require "bundler/setup"
require "active_record/railtie"
require_relative "no_database"

# config/database.yml の代わり。接続先は使い捨てのMySQL。
LAB_DATABASE = {
  "adapter" => "mysql2", "host" => "127.0.0.1", "port" => ENV["LAB_PORT"].to_i, "username" => "recorder",
  "password" => ENV["LAB_PASSWORD"], "database" => "rails_lab_recording"
}
EventsApp.config.define_singleton_method(:database_configuration) { { Rails.env => LAB_DATABASE } }

def lab_tables
  ActiveRecord::Schema.verbose = false
  ActiveRecord::Schema.define do
    drop_table :reservations, if_exists: true
    create_table(:events, force: true) { |t| t.string :title, null: false; t.integer :capacity, null: false }
    create_table(:reservations) do |t|
      t.references :event, null: false, foreign_key: true
      t.string :name, null: false
    end
  end
end

class Event < ActiveRecord::Base
  has_many :reservations
end
class Reservation < ActiveRecord::Base
  belongs_to :event
end
