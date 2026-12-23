require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_view/railtie"
require "active_job/railtie"
require "bundler/setup"
Bundler.require(*Rails.groups)

module Events
  class Application < Rails::Application
    config.load_defaults 8.1
    config.active_job.queue_adapter = :sidekiq
    config.time_zone = "Tokyo"
    # 起動時に1回だけ読み込む。値はコミットハッシュで、記録するときにバージョン名に置き換える。
    revision = root.join("REVISION")
    config.x.release = revision.exist? ? revision.read.strip : "-"
  end
end
