require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "active_job/railtie"

module Events
  class Application < Rails::Application
    config.load_defaults 8.1
    config.time_zone = "Tokyo"
  end
end
