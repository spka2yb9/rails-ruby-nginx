require_relative "boot"
require "rails"
require "action_controller/railtie"
require "securerandom"

LOAD_LOG << "application"
module NightSky
  class Application < Rails::Application
    config.load_defaults 8.1
    config.secret_key_base = SecureRandom.hex(64)
    config.logger = Logger.new(IO::NULL)
    config.hosts << "www.example.com"
    config.file_watcher = ActiveSupport::FileUpdateChecker
    config.action_dispatch.show_exceptions = :none

    config.to_prepare { LOAD_LOG << "prepare" }
    config.before_eager_load { LOAD_LOG << "eager" }
    config.after_initialize { LOAD_LOG << "ready" }
  end
end
