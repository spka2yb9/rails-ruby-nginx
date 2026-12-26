require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "active_job/railtie"
require "action_mailer/railtie"
require "active_storage/engine"
require "bundler/setup"
Bundler.require(*Rails.groups)

module Events
  class Application < Rails::Application
    config.load_defaults 8.1
    config.time_zone = "Tokyo"
    config.i18n.default_locale = :ja
    config.active_job.queue_adapter = :sidekiq
    config.active_storage.service = :local
    # 権限を確認しないURLを作らない（第48章）
    config.active_storage.draw_routes = false
    config.action_mailer.default_url_options = {host: "events.example.com", protocol: "https"}
  end
end
