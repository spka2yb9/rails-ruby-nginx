# frozen_string_literal: true

# 第15章までのアプリに、団体と所属を追加する。
require "active_job/railtie"
require "action_mailer/railtie"
require "csv"
require_relative "../member_setup"
ActiveJob::Base.logger = ActionMailer::Base.logger = nil
ActionMailer::Base.delivery_method = :test
ActiveModel::SecurePassword.min_cost = true

ActiveRecord::Schema.define do
  create_table :organizations do |t|
    t.string :name, null: false
    t.timestamps
  end
  create_table :memberships do |t|
    t.references :organization, null: false, foreign_key: true
    t.references :account, null: false, foreign_key: true
    t.index [:organization_id, :account_id], unique: true
  end
  add_column :events, :title, :string, null: false
  add_reference :events, :organization, foreign_key: true
  add_column :reservations, :created_at, :datetime, null: false
end
[Event, Reservation].each(&:reset_column_information)

PASSWORD = SecureRandom.hex(18)
PEOPLE = {1 => "ito", 2 => "aoki", 3 => "mori", 4 => "host", 5 => "photo", 6 => "desk", 7 => "both", 8 => "left", 9 => "tester"}.freeze
PEOPLE.each { |id, name| Account.create!(id:, email: "#{name}@example.test", password: PASSWORD) }
NAMES = {1 => "伊藤", 2 => "青木 葵", 3 => "森"}.freeze

module Host; end
class Event < ActiveRecord::Base
  belongs_to :organization, optional: true
end
module Tables
  module_function

  def db = ActiveRecord::Base.lease_connection

  # 団体1は星空クラブ、団体2は写真クラブ。予約は [イベントID, 会員ID] の順に追加する。
  def reset(events: [[7, "夜の天体観測会", 3, 4, 1], [8, "写真教室", 5, 5, 2], [12, "流星群の観測会", 300, 4, 1]],
            members: [[1, 4], [1, 6], [2, 5]], booked: [[7, 1], [7, 2], [8, 3], [12, 1], [12, 2], [12, 3]])
    [Login, BookingChange, Reservation, Event].each(&:delete_all)
    %w[memberships organizations].each { |t| db.execute("DELETE FROM #{t}") }
    ["星空クラブ", "写真クラブ"].each.with_index(1) do |name, id|
      db.execute("INSERT INTO organizations VALUES (#{id}, #{db.quote(name)}, NOW(6), NOW(6))")
    end
    members.each.with_index(1) { |(org, account), id| db.execute("INSERT INTO memberships VALUES (#{id}, #{org}, #{account})") }
    events.each do |id, title, capacity, organizer_id, organization_id|
      Event.create!(id:, title:, capacity:, organizer_id:, organization_id:, closes_at: 1.year.from_now)
    end
    booked.each.with_index(1) { |(event_id, account_id), id| Reservation.create!(id:, event_id:, account_id:, name: NAMES[account_id]) }
  end
end

VERSIONS = {ruby: RUBY_VERSION, rails: Rails.version, mysql: Tables.db.select_value("SELECT VERSION()"),
            rspec: RSpec::Core::Version::STRING}.freeze

# ログインした画面から送るリクエスト。
class Screen
  delegate :response, to: :@session

  def initialize(id)
    @session = ActionDispatch::Integration::Session.new(MemberApp).tap(&:https!)
    @session.get "/form"
    @session.post "/login", params: {email: Account.find(id).email, password: PASSWORD, authenticity_token: response.body}
    raise "ログインできません" unless response.status == 204
  end

  def get(path, **params)
    @session.get(path, params:)
    response.body.dup.force_encoding("UTF-8")
  end
end

MemberApp.routes.draw do
  get "/form", to: "logins#form"
  post "/login", to: "logins#create"
  #region routes
  scope "/organizations/:organization_id", module: :host do
    resources :events, only: [] do
      resource :roster, only: :show
    end
    resource :export, only: :show
    resource :summary, only: :show
    resource :ranking, only: :show
  end
  #endregion
end
