require_relative "boot"
require "rails/all"
Bundler.require(*Rails.groups)

module Courses
  class Application < Rails::Application
    config.load_defaults 7.2
    config.time_zone = "Tokyo"
    config.i18n.default_locale = :ja
  end
end
