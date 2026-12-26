# frozen_string_literal: true

# 第94章の記録の準備。第58章までの予約アプリに、支払いのテーブルと、この章で比べるカラムとテーブルを追加する。
require_relative "../booking_app/setup"
require "active_job"
require "active_support/testing/time_helpers"
require "net/http"
require "tempfile"
include ActiveSupport::Testing::TimeHelpers
ActiveJob::Base.logger = nil
class ApplicationJob < ActiveJob::Base; end

ActiveRecord::Schema.define do
  create_table :payments do |t|
    t.references :reservation, foreign_key: true, null: false
    t.integer :amount, null: false
    t.string :state, null: false, default: "processing"
    t.string :provider_id
    t.string :idempotency_key, null: false, index: {unique: true}
    t.timestamps
  end
  create_table :guide_assignments do |t|
    t.references :event, foreign_key: true, null: false
    t.bigint :guide_id, null: false
  end
  # 第82章のキャッシュが使う更新日時。
  add_column :reservations, :updated_at, :datetime
  # 予約の1行に、会計担当と解説員が使う値も保存する場合のカラム。
  #region columns
  change_table :reservations do |t|
    t.string :receipt_name
    t.integer :team
    t.datetime :arrived_at
    t.integer :lock_version, null: false, default: 0
  end
  #endregion
  # 会計担当が使う値と、解説員が使う値を、別のテーブルに保存する場合。
  #region tables
  create_table :receipts do |t|
    t.references :reservation, null: false, foreign_key: true, index: {unique: true}
    t.integer :amount, null: false
    t.string :name
    t.integer :lock_version, null: false, default: 0
  end
  create_table :attendances do |t|
    t.references :reservation, null: false, foreign_key: true, index: {unique: true}
    t.integer :team, null: false
    t.datetime :arrived_at
    t.integer :lock_version, null: false, default: 0
  end
  #endregion
  #region events
  create_table :domain_events do |t|
    t.string :name, null: false
    t.references :reservation, null: false, foreign_key: true
    t.datetime :created_at, null: false
  end
  create_table :event_deliveries do |t|
    t.references :domain_event, null: false, foreign_key: true
    t.string :receiver, null: false
    t.datetime :done_at
    t.index [:domain_event_id, :receiver], unique: true
  end
  #endregion
  #region transfers
  create_table :transfers do |t|
    t.references :from, null: false, foreign_key: {to_table: :reservations}
    t.references :payment, null: false, foreign_key: true
    t.string :step, null: false, default: "charging"
    t.timestamps
  end
  #endregion
end
%w[event reservation booking_intake].each { |name| load File.join(BookingApp::ROOT, "app/models/#{name}.rb") }
%w[checkout payment].each { |name| require_relative "../payment/#{name}" }
require_relative "../repair_records/inquire_payments_job"
ActiveRecord::Base.lease_connection.schema_cache.clear!
ActiveRecord::Base.descendants.reject(&:abstract_class?).each(&:reset_column_information)

class GuideAssignment < ApplicationRecord; end
class Event
  has_many :guide_assignments
end

# ミナト決済の代わり。アプリのプロセスが停止しても残るように、請求と返金をファイルに保存する。
module Minato
  FILE = File.join(RECORDING_ROOT, "minato.json")
  class << self
    # 請求を受け付けた直後に実行する処理
    attr_accessor :accepted

    def reset = File.write(FILE, "[]")
    def all = JSON.parse(File.read(FILE))
    def find(reference) = all.reverse.find { |pay| pay["reference"] == reference }

    def charge(amount:, reference:, card:, key:)
      pay = {"id" => "pay_#{all.size + 1}", "reference" => reference, "amount" => amount, "status" => card == "declined" ? "failed" : "paid"}
      File.write(FILE, JSON.generate([*all, pay]))
      accepted&.call
      pay
    end

    def refund(id, key:)
      list = all
      pay = list.find { |p| p["id"] == id }.merge!("status" => "refunded")
      File.write(FILE, JSON.generate(list))
      pay
    end
  end
end

def at(month, day, hour, min = 0) = Time.zone.local(2027, month, day, hour, min)
def account(id) = Account.find(id)

# 会員IDは、1 伊藤、2 青木 葵、3 森、4 主催者。5以降は名前を付けない参加者。
NAMES = Hash.new { |_, id| "参加者#{id}" }.merge(1 => "伊藤", 2 => "青木 葵", 3 => "森").freeze
module Tables
  ALL = %w[transfers event_deliveries domain_events attendances receipts guide_assignments payments outbound_messages
           booking_changes reservations announcements events].freeze

  # 7月31日の親子の星空教室（イベントID 15、定員10人）だけがある状態に戻す。
  def self.reset
    db = ActiveRecord::Base.lease_connection
    ALL.each do |table|
      db.execute("DELETE FROM #{table}")
      db.execute("ALTER TABLE #{table} AUTO_INCREMENT = 1")
    end
    Minato.reset
    Event.create!(id: 15, capacity: 10, organizer_id: 4, closes_at: at(7, 30, 18))
  end
end
VERSIONS = BookingApp::VERSIONS.except(:rspec)
