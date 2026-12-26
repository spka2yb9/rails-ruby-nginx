require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"

module Events
  class Application < Rails::Application
    config.load_defaults 8.1
    config.eager_load = false
    config.secret_key_base = "0" * 64
    config.logger = Logger.new(IO::NULL)
    config.active_record.dump_schema_after_migration = false
  end
end
