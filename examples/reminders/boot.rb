# frozen_string_literal: true

# app/ のRailsアプリを、このプロセスに読み込む。空のデータベースにテーブルを作り、予約を初期状態に戻すメソッドを用意する。
ENV["RAILS_ENV"] = "staging"
ENV["BUNDLE_GEMFILE"] = File.expand_path("app/Gemfile", __dir__)
ENV["RAILS_LOG_TO_STDOUT"] = nil
ENV["DB_NAME"], ENV["DB_PASSWORD"] = "rails_lab_recording", ENV.fetch("LAB_PASSWORD")
ENV["DATABASE_URL"] = "mysql2://recorder:#{ENV.fetch('LAB_PASSWORD')}@127.0.0.1:#{Integer(ENV.fetch('LAB_PORT'))}/rails_lab_recording"
require_relative "app/config/application"
Rails.application.configure do
  config.logger = Logger.new(IO::NULL)
  config.hosts.clear
end
require_relative "app/config/environment"
require "active_support/testing/time_helpers"
include ActiveSupport::Testing::TimeHelpers

abort "実行記録を作るときは、空のデータベースを使ってください" unless ActiveRecord::Base.lease_connection.tables.empty?
ActiveRecord::Schema.verbose = false
ActiveRecord::Schema.define do
  create_table(:accounts) { |t| t.string :email, null: false, index: {unique: true} }
  create_table :events do |t|
    t.references :organizer, foreign_key: {to_table: :accounts}, null: false
    t.string :title, null: false
    t.datetime :starts_at, null: false
    t.datetime :closes_at, null: false
    t.integer :capacity, null: false
  end
  create_table :reservations do |t|
    t.references :event, foreign_key: true, null: false
    t.references :account, foreign_key: true, null: false
    t.string :name, null: false
    t.string :status, null: false, default: "confirmed"
  end
  create_table :outbound_messages do |t|
    t.references :reservation, foreign_key: true, null: false
    t.string :kind, null: false
    t.string :state, null: false, default: "pending"
    t.integer :attempts, null: false, default: 0
    t.string :provider_id
    t.timestamps
    t.index [:reservation_id, :kind], unique: true
  end
  create_table :mail_stops do |t|
    t.string :email, null: false
    t.string :reason, null: false
    t.datetime :created_at, null: false
    t.index [:email, :reason], unique: true
  end
  #region runs
  create_table :task_runs do |t|
    t.string :name, null: false
    t.date :target_on, null: false
    t.integer :count, null: false
    t.datetime :created_at, null: false
    t.index [:name, :created_at]
  end
  #endregion
end

JST = ActiveSupport::TimeZone["Tokyo"]
PEOPLE = {"伊藤" => "ito", "青木 葵" => "aoki", "森" => "mori", "岡田" => "okada"}.freeze

# 8月21日の天体観測会に伊藤さん、青木さん、森さん、8月22日の太陽の観察会に岡田さんの予約がある状態にする。
def reset
  [MailStop, TaskRun, OutboundMessage, Reservation, Event, Account].each do |model|
    model.delete_all
    model.lease_connection.execute("ALTER TABLE #{model.table_name} AUTO_INCREMENT = 1")
  end
  Account.create!(id: 9, email: "host@example.test")
  Event.create!(id: 7, organizer_id: 9, title: "夜の天体観測会", capacity: 3,
                starts_at: JST.local(2027, 8, 21, 19), closes_at: JST.local(2027, 8, 20, 18))
  Event.create!(id: 11, organizer_id: 9, title: "太陽の観察会", capacity: 10,
                starts_at: JST.local(2027, 8, 22, 10), closes_at: JST.local(2027, 8, 21, 18))
  PEOPLE.each.with_index(1) do |(name, account), id|
    Account.create!(id:, email: "#{account}@example.test")
    Reservation.create!(id:, event_id: name == "岡田" ? 11 : 7, account_id: id, name:)
  end
end

def check(what, got, want)
  got == want or raise "#{what}が予想と違います\n　結果 #{got.inspect}\n　予想 #{want.inspect}"
end

def save(directory, data)
  text = JSON.pretty_generate(data) + "\n"
  [ENV.fetch("LAB_PASSWORD"), Dir.home, Dir.tmpdir, Socket.gethostname].each do |secret|
    raise "実行記録に残してはいけない値が含まれています" if text.include?(secret)
  end
  File.write(File.join(directory, "records.json"), text)
end
