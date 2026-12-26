# frozen_string_literal: true

# 第74章の実行記録に使うRailsアプリの共通部分。APP_ROOT のディレクトリをアプリのルートとして読み込む。
ENV["RAILS_ENV"] = "test"
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_mailer/railtie"
require "active_job/railtie"

class EventsApp < Rails::Application
  config.root = ENV.fetch("APP_ROOT")
  config.load_defaults 8.1
  config.secret_key_base = "dummy"
  config.eager_load = true
  config.time_zone = "Tokyo"
  config.hosts.clear
  config.logger = Logger.new(IO::NULL)
  config.cache_store = :memory_store
  config.action_controller.allow_forgery_protection = false
  config.action_mailer.delivery_method = :test
  config.active_job.queue_adapter = :test
end
Rails.application.initialize!
