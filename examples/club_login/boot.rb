# frozen_string_literal: true

# 第93章の実行記録に使うRailsアプリの起動処理。
ENV["RAILS_ENV"] ||= "production"
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_dispatch/testing/integration"
require "active_support/testing/time_helpers"
require "jwt"
require "json"
require "openssl"
require "puma"
require "puma/minissl"
require "securerandom"

# 記録の中で名前を解決する相手は、ここで起動するPumaだけにする。ほかの名前へは接続できない。
module LocalOnly
  NAMES = %w[events.example.com id.tsudoi.example].freeze
  class << self
    attr_accessor :port
  end

  def open(host, port, *)
    raise SocketError, "記録では #{host} に接続しない" unless NAMES.include?(host) && port == 443

    super("127.0.0.1", LocalOnly.port)
  end
end
TCPSocket.singleton_class.prepend(LocalOnly)

SAME_SITE = {value: :lax}
require File.join(ENV.fetch("APP_ROOT"), "config/application")
Rails.application.configure do
  config.root = ENV.fetch("APP_ROOT")
  # Cookieの SameSite を、記録の途中で変えられるようにする。
  config.session_store :cookie_store, key: "_booking", same_site: ->(*) { SAME_SITE[:value] }
  config.secret_key_base = SecureRandom.hex(64)
  config.eager_load = true
  config.hosts = ["events.example.com"]
  config.cache_store = :memory_store
  config.consider_all_requests_local = false
  config.x.tsudoi_secret = SecureRandom.urlsafe_base64(32)
  config.active_record.encryption.primary_key = SecureRandom.hex(16)
  config.active_record.encryption.deterministic_key = SecureRandom.hex(16)
  config.active_record.encryption.key_derivation_salt = SecureRandom.hex(16)
  config.logger = Logger.new(ENV.fetch("RAILS_LOG_FILE", IO::NULL), formatter: ->(_, _, _, m) { "#{m}\n" })
end
Rails.application.initialize!
# 記録を早く取るため、パスワードのハッシュの計算を最小にする。
ActiveModel::SecurePassword.min_cost = true
