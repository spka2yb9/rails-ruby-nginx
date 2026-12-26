# 第52章の「システムスペック」の記録用。申し込みの画面と、第50章のJavaScriptだけを持つRailsアプリ。
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "capybara/rspec"
require "securerandom"

class BookingApp < Rails::Application
  config.root = File.expand_path("..", __dir__)
  config.load_defaults 8.1
  config.eager_load = false
  config.time_zone = "Tokyo"
  config.secret_key_base = SecureRandom.hex(64)
  config.logger = Logger.new(ENV.fetch("RAILS_LOG_FILE", IO::NULL))
  # rails new で作られる config/environments/test.rb と同じ設定
  config.action_dispatch.show_exceptions = :rescuable
  config.action_controller.allow_forgery_protection = false
end
BookingApp.initialize!
