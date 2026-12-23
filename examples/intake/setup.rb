# frozen_string_literal: true

# 第37〜41章で実行する例の共通の準備。第15章までのアプリに、申し込み経路と受付停止のカラムを追加する。
require_relative "../member_setup"
ActiveRecord::Schema.define do
  add_column :reservations, :source, :string, null: false, default: "web"
  add_column :events, :paused, :boolean, null: false, default: false
  create_table :visits do |t|
    t.references :event, null: false
    t.references :account, null: false
    t.string :name, null: false
  end
end
class Visit < ActiveRecord::Base; end
[Event, Reservation].each(&:reset_column_information)
ActiveModel::SecurePassword.min_cost = true

PEOPLE = {1 => "ito", 2 => "aoki", 3 => "mori", 4 => "host", 5 => "other"}.freeze
NAMES = {1 => "伊藤", 2 => "青木 葵", 3 => "森"}.freeze
PASSWORD = SecureRandom.hex(18)
PEOPLE.each { |id, name| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }

def db = ActiveRecord::Base.lease_connection
VERSIONS = {ruby: RUBY_VERSION, rails: Rails.version, mysql: db.select_value("SELECT VERSION()"),
            rspec: RSpec::Core::Version::STRING}.freeze

# イベントID 7は天体観測会、8は写真教室。booked は予約済みの会員ID。
def reset_events(booked: [1], capacity: 3, closes_at: 1.year.from_now)
  [Login, BookingChange, Reservation, Visit, Event].each(&:delete_all)
  Event.create!(id: 7, capacity:, organizer_id: 4, closes_at:)
  Event.create!(id: 8, capacity: 5, organizer_id: 5, closes_at:)
  booked.each.with_index(1) { |account, id| Reservation.create!(id:, event_id: 7, account_id: account, name: NAMES[account]) }
  db.execute("ALTER TABLE reservations AUTO_INCREMENT = #{booked.size + 1}")
  db.execute("ALTER TABLE booking_changes AUTO_INCREMENT = 1")
end

# ログインした画面からリクエストを送信する。
class Screen
  attr_reader :session
  delegate :response, to: :session

  def initialize(id)
    @session = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
    post "/login", email: Account.find(id).email, password: PASSWORD
    raise "ログインできません" unless response.status == 204
  end

  def post(path, **params)
    @session.get "/form"
    @session.post path, params: {**params, authenticity_token: @session.response.body}
    @session.response.status
  end
end

MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  #region routes
  resources :reservations, only: [:show]
  resources :events, only: [] do
    resources :reservations, only: [:create]
    resources :visits, only: [:create]
  end
  namespace :host do
    resources :events, only: [] do
      resources :reservations, only: [:create]
    end
  end
  #endregion
end
