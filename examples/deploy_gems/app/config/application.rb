require "bundler/setup"
require "rails"
require "action_controller/railtie"
require "active_job/railtie"
Bundler.require(*Rails.groups)

module Events
  class Application < Rails::Application
    config.load_defaults 8.1
    config.eager_load = true
    config.hosts.clear
    config.secret_key_base = SecureRandom.hex(64)
    config.active_job.queue_adapter = :sidekiq
    # 起動に時間がかかるアプリの代わりに、3秒待つ。
    sleep 3
    # 起動時に1回だけ読み込む。値はコミットハッシュで、記録するときにバージョン名に置き換える。
    revision = root.join("REVISION")
    config.x.release = revision.exist? ? revision.read.strip : "-"
  end
end
