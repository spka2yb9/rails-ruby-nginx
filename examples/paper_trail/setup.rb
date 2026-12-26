# frozen_string_literal: true

# 写真クラブの会員サイトから、予約の取り消しと変更履歴に関わる部分だけを作ったアプリ。
require "rails"
require "action_controller/railtie"
require "active_record/railtie"
require "active_support/testing/time_helpers"
require "action_dispatch/testing/integration"
require "json"
require "paper_trail"

class ClubApp < Rails::Application
  config.load_defaults 8.1
  config.eager_load = false
  config.logger = Logger.new(nil)
  config.secret_key_base = "record"
  config.hosts.clear
  config.time_zone = "Asia/Tokyo"
  #region yaml
  config.active_record.yaml_column_permitted_classes = [
    ActiveSupport::TimeWithZone, ActiveSupport::TimeZone, Time, Date
  ]
  #endregion
end
ENV["DATABASE_URL"] = "mysql2://recorder:#{ENV.fetch("LAB_PASSWORD")}@127.0.0.1:#{ENV.fetch("LAB_PORT")}/rails_lab_recording"
ClubApp.initialize!

ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table(:users) { |t| t.string :name, null: false }
  create_table :reservations do |t|
    t.references :user, null: false, foreign_key: true
    t.string :status, null: false, default: "confirmed"
    t.date :due_on, null: false
    t.date :paid_on
    t.timestamps
  end
  # gemの bin/rails generate paper_trail:install --with-changes が作るテーブルと同じ。
  create_table :versions do |t|
    t.string :whodunnit
    t.datetime :created_at
    t.bigint :item_id, null: false
    t.string :item_type, limit: 191, null: false
    t.string :event, null: false
    t.text :object, limit: 1_073_741_823
    t.text :object_changes, limit: 1_073_741_823
    t.index %i[item_type item_id]
  end
end

class ApplicationRecord < ActiveRecord::Base
  primary_abstract_class
end

class User < ApplicationRecord; end

#region model
class Reservation < ApplicationRecord
  belongs_to :user
  has_paper_trail
end
#endregion

class ApplicationController < ActionController::Base
  #region who
  before_action :set_paper_trail_whodunnit
  #endregion
  skip_forgery_protection

  private

  def current_user = User.find(request.headers["X-User"])
end

class ReservationsController < ApplicationController
  def create
    Reservation.create!(id: 3, user: current_user, due_on: "2027-06-10")
    head :created
  end

  #region screen
  def cancel
    ticket = Reservation.find(params[:id])
    ticket.update!(status: "cancelled")
    head :no_content
  end
  #endregion

  #region destroy
  def destroy
    ticket = Reservation.find(params[:id])
    ticket.destroy!
    head :no_content
  end
  #endregion
end

ClubApp.routes.draw do
  resources :reservations, only: %i[create destroy] do
    delete :cancel, on: :member
  end
end
