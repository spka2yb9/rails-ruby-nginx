# frozen_string_literal: true

# 第17章「開示と削除の依頼」で使う小さな予約アプリ。会員、ログイン記録、予約、変更履歴を保存し、ログをファイルに書き出す。
ENV["DATABASE_URL"] = "mysql2://recorder:#{ENV.fetch("LAB_PASSWORD")}@127.0.0.1:#{ENV.fetch("LAB_PORT")}/rails_lab_recording"
require "json"
require "tmpdir"
require "yaml"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_dispatch/testing/integration"

ROOT = Dir.mktmpdir("personal-data-")
at_exit { FileUtils.remove_entry(ROOT) if File.directory?(ROOT) }
LOG_FILE = "#{ROOT}/production.log"

class BookingApp < Rails::Application
  config.root = ROOT
  config.load_defaults 8.1
  config.eager_load = false
  config.time_zone = "Tokyo"
  config.secret_key_base = "0" * 64
  config.hosts << "www.example.com"
  config.logger = ActiveSupport::Logger.new(LOG_FILE)
  config.log_level = :info
  config.colorize_logging = false
  config.action_controller.allow_forgery_protection = false
  config.filter_parameters += [:email, :password, :name, :note]
  # 記録用の値。実際のアプリでは bin/rails db:encryption:init でランダムな値を作る。
  {primary_key: "a" * 32, deterministic_key: "c" * 32, key_derivation_salt: "d" * 32}.each do |key, value|
    config.active_record.encryption[key] = value
  end
end
BookingApp.initialize!

class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class
end

class Account < ApplicationRecord
  has_secure_password
  has_many :logins
  has_many :reservations

  #region erase
  # 予約番号と変更履歴を残し、本人だと分かる値だけを消す
  def erase_personal_data!
    transaction do
      Login.where(account_id: id).delete_all
      reservations.each { |ticket| ticket.update!(name: "削除済み", note: nil) }
      update!(email: "deleted-#{id}@example.invalid", password: SecureRandom.hex(32))
    end
  end
  #endregion
end

class Login < ApplicationRecord
  belongs_to :account
end

class Event < ApplicationRecord
  has_many :reservations
end

class Reservation < ApplicationRecord
  belongs_to :event
  belongs_to :account
  has_many :changes_log, class_name: "BookingChange"
  validates :name, presence: true
  encrypts :note
end

class BookingChange < ApplicationRecord
  belongs_to :reservation
  belongs_to :actor, class_name: "Account"
end

class ReservationsController < ActionController::Base
  #region log
  def create
    ticket = Reservation.create!(ticket_params)
    logger.info("予約を受け付けました 予約番号=#{ticket.id} 名前=#{ticket.name}")
    #endregion
    ticket.changes_log.create!(action: "booked", actor_id: ticket.account_id)
    head 201
  end

  private

  # 記録の予約番号をそろえるため、番号と会員IDもリクエストで受け取る。会員IDがなければ佐々木さんの107にする。
  def ticket_params
    params.expect(reservation: [:id, :account_id, :name, :note]).with_defaults(account_id: 107).merge(event_id: params[:event_id])
  end
end
BookingApp.routes.draw { post "/events/:event_id/reservations", to: "reservations#create" }
