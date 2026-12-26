# frozen_string_literal: true

# 第58章「請求書のPDF」で使うアプリの準備。請求書のモデルは examples/invoices のものを使い、Active Storageを加える。
ENV["DATABASE_URL"] = "mysql2://recorder:#{ENV.fetch("LAB_PASSWORD")}@127.0.0.1:#{ENV.fetch("LAB_PORT")}/rails_lab_recording"
require "logger"
require "rails"
require "active_record/railtie"
require "active_job/railtie"
require "action_controller/railtie"
require "active_storage/engine"
require "ferrum_pdf"

STORAGE = File.join(ENV.fetch("WORK"), "storage")

class PdfApp < Rails::Application
  config.root = __dir__
  config.load_defaults 8.1
  config.eager_load = false
  config.secret_key_base = "0" * 64
  config.logger = Logger.new(IO::NULL)
  config.active_job.queue_adapter = :test
  config.active_storage.service_configurations = {local: {service: "Disk", root: STORAGE}}
  config.active_storage.service = :local
end
class ApplicationController < ActionController::Base; end
require_relative "../invoices/app"
require_relative "../invoices/tables"
require_relative "config/ferrum_pdf"
PdfApp.initialize!

InvoiceTables.create
ActiveRecord::Migration.verbose = false
load Dir[File.join(Gem.loaded_specs["activestorage"].full_gem_path, "db/migrate/*create_active_storage_tables.rb")].first
CreateActiveStorageTables.migrate(:up)
ActiveRecord::Schema.define do
  add_column :customers, :invoice_note, :text
  #region files
  create_table :invoice_files do |t|
    t.references :invoice, null: false, foreign_key: true, index: {unique: true}
    t.timestamps
  end
  #endregion
end
[Customer, Invoice].each(&:reset_column_information)

# 第58章の5月分の請求書。資料もクッキーも1人に1つずつ渡した。
def sample_invoice
  hotel = Customer.create!(id: 304, name: "湖畔ホテル")
  {"2027-05-01" => 12, "2027-05-08" => 9, "2027-05-15" => 14, "2027-05-22" => 11, "2027-05-29" => 8}.each do |date, quantity|
    %w[資料 クッキー].each { |item| hotel.usages.create!(used_on: date, item:, quantity:) }
  end
  Price.create!(item: "資料", starts_on: "2027-01-01", unit_price: 500, tax_rate: 10, reduced: false)
  Price.create!(item: "クッキー", starts_on: "2027-04-01", unit_price: 252, tax_rate: 1, reduced: true)
  Invoice.issue!(hotel, Date.new(2027, 5))
end

def seconds = Process.clock_gettime(Process::CLOCK_MONOTONIC).then { |from| yield; (Process.clock_gettime(Process::CLOCK_MONOTONIC) - from).round(2) }
