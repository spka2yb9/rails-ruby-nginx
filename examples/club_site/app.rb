# frozen_string_literal: true

# 写真クラブの会員サイトのうち、会員登録、ログイン、予約の画面だけを残したアプリ。環境変数 OPTION で、変える設定を1つ選ぶ。
#   now 今の設定　length 15文字以上　lock 5回でロック　leaked 漏えいした一覧にあれば断る　login ログインのときに照合する
#   timeout 操作がないときの期限　landing ログイン後の画面　landing_only 保存したURLを使わない書き方　name 会員登録で名前も保存する
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_mailer/railtie"
require "devise"
require "pwned"

OPTION = ENV.fetch("OPTION")

class ClubApp < Rails::Application
  config.load_defaults 8.1
  config.root = __dir__
  config.eager_load = false
  config.action_dispatch.show_exceptions = :none
  config.logger = Logger.new(IO::NULL)
  config.secret_key_base = SecureRandom.hex(32)
  config.hosts.clear
  config.action_controller.allow_forgery_protection = false
  config.action_mailer.delivery_method = :test
  config.action_mailer.default_url_options = {host: "club.example.com", protocol: "https"}
end

Devise.setup do |config|
  require "devise/orm/active_record"
  config.mailer_sender = "club@example.com"
  # 時間は調べないので、1回の計算は短くする。
  config.stretches = 1
  config.password_length = 15..128 if OPTION == "length"
  config.maximum_attempts = 5
  config.timeout_in = 30.minutes
  config.expire_all_remember_me_on_sign_out = true
  config.responder.error_status = :unprocessable_content
  config.responder.redirect_status = :see_other
end

server = {adapter: "mysql2", host: "127.0.0.1", port: ENV.fetch("LAB_PORT"), username: "root", password: ENV.fetch("LAB_PASSWORD")}
ActiveRecord::Base.establish_connection(server)
ActiveRecord::Base.connection.recreate_database("club_#{OPTION}")
ENV["DATABASE_URL"] = "mysql2://root:#{server[:password]}@127.0.0.1:#{server[:port]}/club_#{OPTION}"
ActiveRecord::Base.establish_connection(server.merge(database: "club_#{OPTION}"))
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table :users do |t|
    t.string :name
    t.string :email, null: false, index: {unique: true}
    t.string :encrypted_password, null: false
    t.string :reset_password_token, index: {unique: true}
    t.datetime :reset_password_sent_at
    t.datetime :remember_created_at
    t.integer :failed_attempts, null: false, default: 0
    t.string :unlock_token, index: {unique: true}
    t.datetime :locked_at
    t.timestamps
  end
end

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end

if OPTION == "leaked"
  require_relative "club/user"
else
  class User < ApplicationRecord
    devise :database_authenticatable, :registerable, :recoverable, :rememberable, :validatable
    devise :lockable if OPTION == "lock"
    devise :timeoutable if OPTION == "timeout"
  end
end

ClubApp.initialize!

# 画面に載せるコードから、選んだ設定の部分だけを読み込む。
shown = File.read(File.join(__dir__, "club/application_controller.rb"))
part = ->(name) { shown[/#region #{name}\n(.*?)#endregion/m, 1] }
class ApplicationController < ActionController::Base
end
ApplicationController.class_eval(part.call(OPTION)) if %w[landing name].include?(OPTION)
if OPTION == "landing_only"
  class ApplicationController
    def after_sign_in_path_for(_resource) = reservations_path
  end
end

class ReservationsController < ApplicationController
  before_action :authenticate_user!
  def index = render(plain: current_user.email)
  def show = render(plain: "予約番号#{params[:id]}")
end

if OPTION == "login"
  module Users; end
  require_relative "club/sessions_controller"
end
