# frozen_string_literal: true

# 第60〜64章で使う予約アプリケーション。使い捨てのMySQLに接続し、本番環境と同じ設定で動かす。
ENV["RAILS_ENV"] = "production"
require "bundler/setup"
require "rails"
require "active_record/railtie"
require "action_controller/railtie"
require "action_view/railtie"
require "securerandom"
require "tmpdir"

class EventsApp < Rails::Application
  config.root = ENV["LAB_ROOT"] || Dir.mktmpdir("events-").tap { |dir| at_exit { FileUtils.remove_entry(dir) } }
  config.load_defaults 8.1
  config.secret_key_base = ENV["LAB_SECRET"] || SecureRandom.hex(64)
  config.time_zone = "Tokyo"
  config.hosts.clear
  config.eager_load = false
  config.filter_parameters += [:email, :name, :note]
  config.consider_all_requests_local = false
  config.action_controller.default_protect_from_forgery = false
  config.logger = ActiveSupport::TaggedLogging.new(Logger.new(ENV.fetch("RAILS_LOG_FILE", IO::NULL), formatter: ->(_, _, _, m) { "#{m}\n" }))
  config.log_level = :info
  config.log_tags = [:request_id]
  database = {
    "adapter" => "mysql2", "host" => "127.0.0.1", "port" => ENV["LAB_PORT"].to_i, "username" => "recorder",
    "password" => ENV["LAB_PASSWORD"], "database" => "rails_lab_recording", "pool" => 25
  }
  config.define_singleton_method(:database_configuration) { {Rails.env => database} }
end

module LabTables
  def self.create
    ActiveRecord::Schema.verbose = false
    ActiveRecord::Schema.define do
      create_table(:accounts) { |t| t.string :email, null: false, index: {unique: true} }
      create_table(:logins) { |t| t.references :account, null: false, foreign_key: true }
      create_table :events do |t|
        t.references :organizer, null: false, foreign_key: {to_table: :accounts}
        t.string :title, null: false
        t.integer :capacity, null: false
        t.datetime :closes_at, null: false
        t.timestamps
      end
      create_table :reservations do |t|
        t.references :event, null: false, foreign_key: true
        t.references :account, null: false, foreign_key: true
        t.string :name, null: false
        t.string :source, null: false, default: "web"
        t.string :status, null: false, default: "confirmed"
        t.datetime :created_at, null: false
      end
      create_table :booking_changes do |t|
        t.references :reservation, null: false, foreign_key: true
        t.references :actor, null: false, foreign_key: {to_table: :accounts}
        t.string :action, null: false
        t.datetime :created_at, null: false
      end
    end
  end

  # イベント、主催者、会員を作成する。会員IDは2から始まる。
  def self.fill(members:, capacity: 300)
    Account.insert_all!((1..members + 1).map { |id| {id:, email: "member#{id}@example.test"} })
    Event.create!(id: 12, organizer_id: 1, title: "流星群の観測会", capacity:, closes_at: Time.zone.local(2027, 8, 11, 18))
  end
end

class Account < ActiveRecord::Base
  has_many :reservations
  has_many :hosted_events, class_name: "Event", foreign_key: :organizer_id
end
class Login < ActiveRecord::Base
  belongs_to :account
end
class Event < ActiveRecord::Base
  belongs_to :organizer, class_name: "Account"
  has_many :reservations
  def open_for_changes?(now = Time.current) = now < closes_at
end
class Reservation < ActiveRecord::Base
  class Closed < StandardError; end
  class Conflict < StandardError; end
  belongs_to :event
  belongs_to :account
  has_many :changes_log, class_name: "BookingChange"
  validates :name, presence: true
  scope :confirmed, -> { where(status: "confirmed") }
end
class BookingChange < ActiveRecord::Base
  belongs_to :reservation
  belongs_to :actor, class_name: "Account"
end
# 第37章で1つにまとめた、予約の受付処理
require_relative "../intake/gathered/booking_intake"

class ApplicationController < ActionController::Base
  before_action :require_account
  rescue_from(Reservation::Closed, Reservation::Conflict) { |e| render plain: e.message, status: :conflict }
  rescue_from(ActiveRecord::RecordInvalid) { head :unprocessable_content }
  rescue_from(ActiveRecord::RecordNotFound) { head :not_found }

  private

  def require_account
    @account = Login.find_by(id: session[:login_id])&.account
    head :unauthorized unless @account
  end
end
# 実行記録を取るためのログイン。会員IDだけを指定する。
class LoginsController < ApplicationController
  skip_before_action :require_account
  def create
    session[:login_id] = Login.find_or_create_by!(account_id: params[:id]).id
    head :no_content
  end
end
