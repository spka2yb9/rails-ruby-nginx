# frozen_string_literal: true

# 第42〜46章の実行記録を作るための、予約とメールのアプリ。会員と予約のコードは、第12〜36章と同じものを読み込む。
# 実行記録を作るテストと、別のプロセスで動くSidekiqの両方が、このファイルを読み込む。
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "active_job/railtie"
require "action_mailer/railtie"
require "action_dispatch/testing/integration"
require "securerandom"
require "json"
require "tmpdir"
if ENV["REDIS_URL"]
  require "sidekiq"
  require "sidekiq/rails"
end

RECORDING_ROOT = Dir.mktmpdir("booking-notices-")
BOOTED = Process.pid
at_exit { FileUtils.remove_entry(RECORDING_ROOT) if Process.pid == BOOTED }
FileUtils.mkdir_p(File.join(RECORDING_ROOT, "public"))
File.write(File.join(RECORDING_ROOT, "public/500.html"), "処理を完了できませんでした")
ENV["DATABASE_URL"] = "mysql2://recorder:#{ENV.fetch("LAB_PASSWORD")}@127.0.0.1:#{Integer(ENV.fetch("LAB_PORT"))}/rails_lab_recording?pool=10"

class MemberApp < Rails::Application
  config.root = RECORDING_ROOT
  config.load_defaults 8.1
  config.secret_key_base = SecureRandom.hex(64)
  config.eager_load = false
  config.time_zone = "Tokyo"
  config.i18n.default_locale = :ja
  config.i18n.load_path << File.expand_path("../confirmation_mail/ja.yml", __dir__)
  config.hosts << "www.example.com"
  config.logger = Logger.new(IO::NULL)
  config.consider_all_requests_local = false
  config.action_dispatch.show_exceptions = ENV["LAB_RAISE"] ? :none : :all
  config.action_controller.allow_forgery_protection = false
  config.active_job.queue_adapter = :sidekiq if ENV["REDIS_URL"]
  config.action_mailer.delivery_method = :smtp
  config.action_mailer.default_url_options = {host: "events.example.com", protocol: "https"}
  config.action_mailer.smtp_settings = {address: "127.0.0.1", port: ENV["SMTP_PORT"].to_i, open_timeout: 2, read_timeout: 10}
end
MemberApp.initialize!
ActionMailer::Base.prepend_view_path(File.expand_path("../confirmation_mail/views", __dir__))
require_relative "../member_service"
require_relative "../confirmation_mail/mailer"
MemberApp.routes.draw do
  post "/events/:event_id/reservations", to: "confirmations#create"
  post "/later/:event_id", to: "queued_confirmations#create"
  get "/reservations/:id", to: "reservations#show", as: :reservation
end

#region intake
class BookingIntake
  def self.call(event:, account:, name:, source:)
    event.reserve!(account, name)
  end
end
#endregion
