# frozen_string_literal: true

require "rails"
require "action_controller/railtie"
require "active_record"
require "active_support/testing/time_helpers"
require "action_dispatch/testing/integration"
require "securerandom"
require "json"
require "rspec"
require "tmpdir"

# 起動時に使うファイルとシークレットは、このプロセスの終了時に破棄する。
RECORDING_ROOT = Dir.mktmpdir("booking-spec-")
at_exit { FileUtils.remove_entry(RECORDING_ROOT) }
class MemberApp < Rails::Application
  config.root = RECORDING_ROOT
  config.load_defaults 8.1
  config.secret_key_base = SecureRandom.hex(64)
  config.eager_load = false
  config.time_zone = "Tokyo"
  config.hosts << "www.example.com"
  config.logger = Logger.new(IO::NULL)
  config.action_dispatch.show_exceptions = :none
  config.action_controller.allow_forgery_protection = true
  #region session
  config.session_store :cookie_store, key: "_booking", secure: true,
                        httponly: true, same_site: :lax
  config.filter_parameters += [:password, :email, :name, :note, :authenticity_token]
  #endregion
end
MemberApp.initialize!

ActiveRecord::Base.establish_connection(
  adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")),
  username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"
)
db = ActiveRecord::Base.lease_connection
abort "実行記録を作るときは空のデータベースを使ってください" unless db.tables.empty?
ActiveRecord::Schema.define do
  create_table :accounts do |t|
    t.string :email, null: false, index: {unique: true}
    t.string :password_digest, null: false
  end
  create_table :logins do |t|
    t.references :account, foreign_key: true, null: false
    t.datetime :expires_at, null: false
  end
  create_table :events do |t|
    t.references :organizer, foreign_key: {to_table: :accounts}, null: false
    t.datetime :closes_at, null: false
    t.integer :capacity, null: false
  end
  create_table :reservations do |t|
    t.references :event, foreign_key: true, null: false
    t.references :account, foreign_key: true, null: false
    t.string :name, null: false
    t.string :note
    t.string :status, null: false, default: "confirmed"
  end
  create_table :booking_changes do |t|
    t.references :reservation, foreign_key: true, null: false
    t.references :actor, foreign_key: {to_table: :accounts}, null: false
    t.string :action, null: false
    t.timestamps
  end
end

require_relative "member_service"
MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  delete "/logout", to: "logins#destroy"
  get "/me", to: "logins#show"
  get "/reservations/:id", to: "reservations#show"
  get "/events/:event_id/roster", to: "reservations#roster"
  patch "/reservations/:id", to: "reservations#update"
  post "/reservations/:id/cancel", to: "reservations#cancel"
  get "/checks", to: "checks#show"
end
