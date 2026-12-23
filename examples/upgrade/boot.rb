# frozen_string_literal: true

# 1つのプロセスに、環境変数で選んだ設定を1つだけ読み込む。
require "rails"
require "action_controller/railtie"
require "active_job/railtie"
require "active_record/railtie"
require "action_dispatch/testing/integration"
require "json"

HERE = __dir__
class UpgradeApp < Rails::Application
  config.root = ENV.fetch("APP_ROOT")
  config.paths["config/database"] = "#{HERE}/config/database.yml"
  config.load_defaults ENV.fetch("DEFAULTS", "8.1")
  config.eager_load = false
  config.secret_key_base = ENV.fetch("SECRET")
  config.hosts << "www.example.com"
  config.time_zone = "Tokyo"
  config.logger = ActiveSupport::Logger.new(File.join(ENV.fetch("APP_ROOT"), "test.log"))
  config.log_level = :warn
  config.action_dispatch.show_exceptions = :none
  config.action_controller.allow_forgery_protection = false
  # Cookieの中身の形式は、どの設定でもJSONにそろえる。
  config.action_dispatch.cookies_serializer = :json
  config.session_store :cookie_store, key: "_booking"
  ENV.fetch("SETUP", "").split(",").each { |name| class_eval(File.read("#{HERE}/config/#{name}.rb"), "config/#{name}.rb") }
end
UpgradeApp.initialize!
