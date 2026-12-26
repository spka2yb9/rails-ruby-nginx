# frozen_string_literal: true

# Deviseの :confirmable を使うアプリで、メールアドレスを変えたときの動作を記録する。
ENV["RAILS_ENV"] = "production"
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_mailer/railtie"
require "devise"
require "devise/orm/active_record"
require "action_dispatch/testing/integration"
require "active_support/testing/time_helpers"
require "json"

ENV["DATABASE_URL"] = "mysql2://recorder:#{ENV.fetch("LAB_PASSWORD")}@127.0.0.1:#{ENV.fetch("LAB_PORT")}/rails_lab_recording"

class ClubApp < Rails::Application
  config.root = __dir__
  config.load_defaults 8.1
  config.eager_load = false
  config.secret_key_base = SecureRandom.hex(64)
  config.hosts.clear
  config.logger = Logger.new(nil)
  config.action_controller.allow_forgery_protection = false
  config.action_mailer.delivery_method = :test
  config.action_mailer.default_url_options = {host: "club.example.com"}
  paths["config/routes.rb"] = "routes.rb"
end

Devise.setup do |config|
  config.mailer_sender = "club@example.com"
  config.secret_key = SecureRandom.hex(64)
end
DEFAULTS = {reconfirmable: Devise.reconfirmable, notify: Devise.send_email_changed_notification, confirm_within: Devise.confirm_within}.freeze

class ApplicationController < ActionController::Base; end

# ルーティングの devise_for がこのクラスを参照するので、先に定義する。
class User < ActiveRecord::Base
  devise :database_authenticatable, :registerable, :confirmable
end

ClubApp.initialize!

ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table :users, force: true do |t|
    t.string :email, null: false
    t.string :encrypted_password, null: false
    t.string :confirmation_token
    t.datetime :confirmed_at
    t.datetime :confirmation_sent_at
    t.string :unconfirmed_email
    t.index :email, unique: true
  end
end

include ActiveSupport::Testing::TimeHelpers

PASSWORD = SecureRandom.hex(10)
OLD = "sasaki@example.com"

# 確認が済んでいる会員を1人作る。waiting なら、新しいアドレスの確認を待っている途中の会員にする。
def member(waiting: false)
  User.delete_all
  user = User.new(id: 107, email: OLD, password: PASSWORD, confirmed_at: Time.current)
  user.skip_confirmation_notification!
  user.save!
  user.update!(email: "sasaki.new@example.com") if waiting
  ActionMailer::Base.deliveries.clear
  User.find(107)
end

def state
  user = User.find(107)
  {email: user.email, unconfirmed: user.unconfirmed_email, mails: ActionMailer::Base.deliveries.map { |mail| [mail.to.first, mail.subject] }}
end

def browser = ActionDispatch::Integration::Session.new(Rails.application).tap { |b| b.host! "club.example.com" }

# 第17章の、架空の値への置き換え
#region replace
def with_update(user) = user.update!(email: "member-#{user.id}@example.invalid")

def with_columns(user) = user.update_columns(email: "member-#{user.id}@example.invalid", unconfirmed_email: nil)

def erase(user)
  user.skip_reconfirmation!
  user.update!(email: "deleted-#{user.id}@example.invalid", unconfirmed_email: nil, password: SecureRandom.hex(32))
end
#endregion
replaced = %i[with_update with_columns erase].to_h do |way|
  [way, [false, true].map { |waiting| send(way, member(waiting:)); state }]
end

# 第54章の表。標準の変更画面は update_with_password を呼び出す。
change = {}
user = member
change[:without_password] = {saved: user.update_with_password(email: "sasaki.new@example.com"), error: user.errors.full_messages, **state}
change[:with_password] = {saved: member.update_with_password(email: "sasaki.new@example.com", current_password: PASSWORD), **state}
Devise.send_email_changed_notification = true
member.update_with_password(email: "sasaki.new@example.com", current_password: PASSWORD)
change[:notify] = state
Devise.send_email_changed_notification = DEFAULTS[:notify]

# 1年後に、ログインしていないブラウザで確認のリンクを開く
member.update!(email: "sasaki.new@example.com")
link = ActionMailer::Base.deliveries.last.body.to_s[%r{/users/confirmation\?confirmation_token=[^"]+}]
opened = browser
travel(1.year) { opened.get link }
change[:opened] = {status: opened.response.status, **state.slice(:email, :unconfirmed)}

# 前からいる会員の confirmed_at が空のままなら、ログインできない
login = ->(confirmed_at) {
  member.update_columns(confirmed_at:)
  page = browser
  page.post "/users/sign_in", params: {user: {email: OLD, password: PASSWORD}}
  {status: page.response.status, location: page.response.location&.sub("http://club.example.com", ""), message: page.flash[:alert]}
}
change[:login] = {confirmed: login.(Time.current), empty: login.(nil)}

puts JSON.pretty_generate(versions: {rails: Rails.version, devise: Gem.loaded_specs["devise"].version.to_s}, defaults: DEFAULTS, replaced:, change:)
