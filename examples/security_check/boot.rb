# frozen_string_literal: true

# 第53章の実行記録に使うRailsアプリの起動処理。APP_ROOT のディレクトリをアプリのルートとして読み込む。
ENV["RAILS_ENV"] ||= "production"
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "propshaft"
require "importmap-rails"
require "json"
require "securerandom"

# 記録の中だけで応答する、別のサイトのページ。
class OtherSites
  PAGES = {
    "kouza.example.org" => "市民講座の案内サイト",
    "attacker.example.net" => "偽のログイン画面"
  }.freeze
  def initialize(app) = @app = app
  def call(env)
    title = PAGES[env["HTTP_HOST"]] or return @app.call(env)
    [200, {"content-type" => "text/html; charset=utf-8"}, ["<!DOCTYPE html><title>#{title}</title><h1>#{title}</h1>"]]
  end
end
# 届いたCSPの違反の報告を、1行ずつファイルに残す。
class Reports
  def initialize(app) = @app = app
  def call(env)
    if env["PATH_INFO"] == "/csp_reports"
      File.write(ENV.fetch("CSP_REPORTS"), "#{JSON.generate(JSON.parse(env["rack.input"].read))}\n", mode: "a")
      env["rack.input"].rewind if env["rack.input"].respond_to?(:rewind)
    end
    @app.call(env)
  end
end

require File.join(ENV.fetch("APP_ROOT"), "config/application")
Rails.application.configure do
  config.root = ENV.fetch("APP_ROOT")
  config.secret_key_base = SecureRandom.hex(64)
  config.eager_load = true
  if Rails.env.test? # rails new が作る config/environments/test.rb と同じ値にする。
    config.force_ssl = false
    config.action_controller.allow_forgery_protection = false
    config.cache_store = :null_store
  else
    config.hosts = ["events.example.com", "127.0.0.1"]
    config.cache_store = :memory_store
  end
  config.consider_all_requests_local = false
  config.logger = Logger.new(ENV.fetch("RAILS_LOG_FILE", IO::NULL), formatter: ->(_, _, _, m) { "#{m}\n" })
  config.middleware.insert_before 0, Reports if ENV["CSP_REPORTS"]
  config.middleware.insert_before 0, OtherSites
end
Rails.application.initialize!
# 記録を早く取るため、パスワードのハッシュの計算を最小にする。
ActiveModel::SecurePassword.min_cost = true
