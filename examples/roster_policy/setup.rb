# frozen_string_literal: true

# 受付を手伝うスタッフを加えた小さなアプリ。第15章から後のコードには含めない。
require "rails"
require "action_view/railtie"
require_relative "../member_setup"
require "pundit"
require "csv"

ActiveRecord::Migration.verbose = false
ActiveModel::SecurePassword.min_cost = true
ActiveRecord::Schema.define do
  create_table :event_staffs do |t|
    t.references :event, foreign_key: true, null: false
    t.references :account, foreign_key: true, null: false
  end
  add_column :reservations, :arrived_at, :datetime
end
Reservation.reset_column_information

class EventStaff < ActiveRecord::Base
  belongs_to :event
  belongs_to :account
end

class Event
  has_many :event_staffs

  # 受付を手伝うスタッフとして登録されているか。
  def staff?(account) = event_staffs.exists?(account:)
end

class Account
  #region manages
  # イベントの主催者か、受付を手伝うスタッフなら true を返す
  def manages?(event)
    event.organizer == self || event.staff?(self)
  end
  #endregion
end

Dir["#{__dir__}/policies/*.rb"].sort.each { |path| require path }
MemberController.prepend_view_path(__dir__)

# 書き方ごとに、別の名前空間に読み込む。ファイルの中は、読者のアプリと同じ書き方にしておく。
Scattered, Plain, WithPundit, Hidden, Chosen = Array.new(5) { Module.new }
[Scattered, Plain, WithPundit, Hidden, Chosen].each do |space|
  Dir["#{__dir__}/#{space.name.underscore}/*.rb"].sort.each { |path| space.module_eval(File.read(path), path) }
end
# after_action で、authorize の書き忘れを調べるアプリ。
module Checked
  class ReservationsController < WithPundit::ReservationsController
    after_action :verify_authorized
  end
end

# どの書き方でも同じURLで操作できるように、記録するたびにルートを入れ替える。
def use(space)
  MemberApp.routes.draw do
    get "/form", to: "logins#form"
    post "/login", to: "logins#create"
    scope module: space.name.underscore do
      resources :reservations, only: [:show, :edit, :update]
      get "/events/:event_id/roster", to: "reservations#roster"
      post "/reservations/:id/check_in", to: "reservations#check_in"
    end
  end
end
