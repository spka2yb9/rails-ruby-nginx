module Booking
  class Application < Rails::Application
    config.load_defaults 8.1
    config.time_zone = "Tokyo"
    config.session_store :cookie_store, key: "_booking", same_site: :lax
    config.force_ssl = true
  end
end
