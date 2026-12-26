# frozen_string_literal: true

# 予約サービスのうち、募集ページと、前のシステムのURLを受け取る部分。データベースには seed.rb が里山クラブのデータを移しておく。
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "securerandom"

class Site < Rails::Application
  config.root = ENV.fetch("APP_ROOT")
  config.load_defaults 8.1
  config.eager_load = true
  config.time_zone = "Tokyo"
  config.secret_key_base = SecureRandom.hex(64)
  config.consider_all_requests_local = false
  config.logger = Logger.new(IO::NULL)
end
Site.initialize!
map("/up") { run ->(_) { [200, {}, ["ok"]] } }
run Site
