# 第41章の記録用。第40章までのアプリから、この章のテストで使うモデルだけを取り出したRailsアプリ。
require "rails"
require "active_record/railtie"

class BookingApp < Rails::Application
  config.root = File.expand_path("..", __dir__)
  config.load_defaults 8.1
  config.eager_load = false
  config.time_zone = "Tokyo"
  config.logger = Logger.new(IO::NULL)
end
BookingApp.initialize!
