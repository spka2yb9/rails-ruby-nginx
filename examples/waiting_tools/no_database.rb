# frozen_string_literal: true

# 第11部の実行記録に使う小さなRailsアプリ。config.ru から読み込み、Pumaで動かす。
ENV["RAILS_ENV"] ||= "production"
require "bundler/setup"
require "rails"
require "action_controller/railtie"
require "securerandom"

class EventsApp < Rails::Application
  config.root = __dir__
  config.load_defaults 8.1
  config.secret_key_base = SecureRandom.hex(64)
  config.time_zone = "Tokyo"
  config.eager_load = false
  config.hosts.clear
  config.consider_all_requests_local = false
  config.action_controller.perform_caching = false
  config.action_controller.default_protect_from_forgery = false
  config.logger = ActiveSupport::TaggedLogging.new(Logger.new(ENV.fetch("RAILS_LOG_FILE", IO::NULL), formatter: ->(_, _, _, m) { "#{m}\n" }))
  config.log_level = ENV.fetch("RAILS_LOG_LEVEL", "info")
  config.log_tags = [:request_id]
end
