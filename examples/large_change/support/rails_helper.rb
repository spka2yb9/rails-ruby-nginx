# frozen_string_literal: true

# 今いるディレクトリをアプリのルートにして、記録用のMySQLにつなぐ。テーブルは db/migrate から作り直す。
ENV["RAILS_ENV"] = "test"
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_mailer/railtie"
require "active_job/railtie"

class EventsApp < Rails::Application
  config.root = Dir.pwd
  config.load_defaults 8.1
  config.secret_key_base = "dummy"
  config.eager_load = true
  config.time_zone = "Tokyo"
  config.hosts.clear
  config.logger = Logger.new(IO::NULL)
  config.action_controller.allow_forgery_protection = false
  config.action_dispatch.show_exceptions = :none
  config.action_mailer.delivery_method = :test
  config.action_mailer.default_url_options = {host: "events.example.com", protocol: "https"}
  config.active_job.queue_adapter = :test
  # 話の日付が、記録した日より後になるため
  config.active_record.validate_migration_timestamps = false
  database = {
    "adapter" => "mysql2", "host" => "127.0.0.1", "port" => Integer(ENV.fetch("LAB_PORT")),
    "username" => "recorder", "password" => ENV.fetch("LAB_PASSWORD"), "database" => "rails_lab_recording"
  }
  config.define_singleton_method(:database_configuration) { {"test" => database} }
end
Rails.application.initialize!
# 実行記録のためのログイン。会員IDだけを指定する。
class LoginsController < ActionController::Base
  def create
    session[:login_id] = Login.create!(account_id: params[:account_id]).id
    head :no_content
  end
end

connection = ActiveRecord::Base.lease_connection
connection.disable_referential_integrity { connection.tables.each { |table| connection.drop_table(table) } }
ActiveRecord::Migration.verbose = false
ActiveRecord::MigrationContext.new("db/migrate").migrate

require "rspec/rails"
RSpec.configure do |config|
  config.use_transactional_fixtures = true
  config.backtrace_exclusion_patterns << %r{large_change/support}
  config.include ActiveJob::TestHelper
  config.include(Module.new do
    def create_event
      Event.create!(title: "子ども工作教室", organizer: Account.create!(email: "host@example.test"))
    end

    def book(event, name, status: "confirmed")
      event.reservations.create!(account: Account.create!(email: "guest@example.test"), name:, status:)
    end

    def log_in(account) = post("/logins", params: {account_id: account.id})
  end)
end
