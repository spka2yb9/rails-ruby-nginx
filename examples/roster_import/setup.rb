# frozen_string_literal: true

# 第38章で実行する例の準備。第37章のアプリにActive Storageを追加する。
require "rails"
ENV["DATABASE_URL"] = "mysql2://recorder:#{ENV.fetch("LAB_PASSWORD")}@127.0.0.1:#{ENV.fetch("LAB_PORT")}/rails_lab_recording"
require "active_job/railtie"
require "active_storage/engine"
STORAGE = Dir.mktmpdir("roster-storage-")
RAILS_LOG = StringIO.new
ActiveSupport.on_load(:before_configuration) do
  config.active_storage.service = :local
  config.active_storage.service_configurations = {local: {service: "Disk", root: STORAGE}}
  config.active_storage.draw_routes = ENV["DRAW_ROUTES"] != "false"
  config.active_job.queue_adapter = :test
end
require_relative "../intake/setup"
at_exit { FileUtils.remove_entry(STORAGE) }

ActiveRecord::Migration.verbose = false
load Dir[File.join(Gem.loaded_specs["activestorage"].full_gem_path, "db/migrate/*create_active_storage_tables.rb")].first
CreateActiveStorageTables.migrate(:up)
#region tables
ActiveRecord::Schema.define do
  create_table :roster_imports do |t|
    t.references :event, null: false, foreign_key: true
    t.references :uploaded_by, null: false, foreign_key: {to_table: :accounts}
    t.string :state, null: false, default: "uploaded"
    t.timestamps
  end
  create_table :roster_import_rows do |t|
    t.references :roster_import, null: false, foreign_key: true
    t.integer :line, null: false
    t.string :email, null: false
    t.string :name, null: false
    t.string :state, null: false, default: "pending"
    t.string :reason
    t.references :reservation, foreign_key: true
  end
end
#endregion

class Event
  has_many :roster_imports
end
load File.join(__dir__, "../intake/gathered/booking_intake.rb")
load File.join(__dir__, "../intake/gathered/reservation.rb")
module Host; end
%w[roster_import roster_import_row host_roster_imports_controller].each { |f| require_relative f }

{6 => "takahashi", 7 => "kobayashi"}.each { |id, name| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }

# 定義済みのルートを残したまま、Active Storageとインポートのルートを追加する。
MemberApp.routes.disable_clear_and_finalize = true
load File.join(Gem.loaded_specs["activestorage"].full_gem_path, "config/routes.rb")
MemberApp.routes.draw do
  namespace :host do
    #region routes
    resources :events, only: [] do
      resources :roster_imports, only: [:create, :show] do
        get :file, on: :member
      end
    end
    #endregion
  end
end
MemberApp.routes.finalize!
