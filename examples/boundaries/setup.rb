# frozen_string_literal: true

# 第58章までのアプリのうち、返金に関係する部分だけを用意する。決済側のデータは、同じDBにも別のDBにも置ける。
require "active_job/railtie"
require_relative "../member_setup"
require_relative "../idempotency/relay"
ActiveJob::Base.logger = nil
RSpec.configure { |c| c.expect_with(:rspec) { |e| e.max_formatted_output_length = nil } }

config = ActiveRecord::Base.connection_db_config.configuration_hash
billing = config.merge(database: "rails_lab_billing", port: Integer(ENV.fetch("BILLING_PORT", config[:port])))
ActiveRecord::Base.configurations = {"test" => {"primary" => config, "billing" => billing}}
payments = lambda do |t|
  t.bigint :reservation_id, null: false, index: true
  t.integer :amount, null: false, default: 500
  t.string :state, null: false, default: "paid"
  t.string :provider_id, null: false
end
ActiveRecord::Schema.verbose = ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  add_column :events, :starts_at, :datetime, null: false
  create_table(:payments, &payments)
  create_table :refund_requests do |t|
    t.references :reservation, null: false, foreign_key: true
    t.datetime :sent_at
  end
end
Event.reset_column_information

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end
class ApplicationJob < ActiveJob::Base; end
# 決済側のDBに直接接続するためのクラス。記録とテストの準備だけに使う。
class BillingDb < ActiveRecord::Base
  self.abstract_class = true
  connects_to database: {writing: :billing}
end
BillingDb.connection.create_table(:payments, &payments)

# ミナト決済の代わり。返金を受け付けて金額を記録する。amountを省くと全額を返金する。
module Minato
  LOG = []
  def self.refund(_id, key:, amount: nil) = LOG << (amount || 500)
end

module Tables
  module_function

  STARTS_AT = Time.utc(2027, 8, 21, 10)
  DATABASES = [ActiveRecord::Base, BillingDb].freeze

  # 予約番号1の伊藤さんと、予約番号2の青木さんが、500円ずつ支払った状態にする。
  def reset
    DATABASES.each { |db| %w[refunds payments].each { |t| db.connection.delete("DELETE FROM #{t}") if db.connection.table_exists?(t) } }
    %w[refund_requests booking_changes reservations events accounts].each { |t| ActiveRecord::Base.connection.delete("DELETE FROM #{t}") }
    [1, 2, 4].each { |id| Account.insert({id:, email: "guest#{id}@example.test", password_digest: "-"}) }
    Event.create!(id: 7, capacity: 3, organizer_id: 4, starts_at: STARTS_AT, closes_at: STARTS_AT - 25.hours)
    {1 => "伊藤", 2 => "青木 葵"}.each { |id, name| Reservation.create!(id:, event_id: 7, account_id: id, name:) }
    DATABASES.each do |db|
      db.connection.insert("INSERT INTO payments (id, reservation_id, provider_id) VALUES (1, 1, 'pay_1'), (2, 2, 'pay_2')")
    end
  end

  def refund_rows
    DATABASES.sum { |db| db.connection.table_exists?("refunds") ? db.connection.select_value("SELECT COUNT(*) FROM refunds") : 0 }
  end

  # 仕様変更のマイグレーションを元に戻す。
  def restore
    DATABASES.each do |db|
      db.connection.drop_table(:refunds, if_exists: true)
      db.connection.remove_column(:payments, :refund_amount, if_exists: true)
    end
  end
end

# designs/ の構成を読み込む。第18章のモデルに加えるファイルはloadで、残りはRailsと同じZeitwerkで読み込む。
module Design
  def self.load(dir)
    reopened = Dir["#{dir}/{,events/}app/models/{reservation,event}.rb"]
    loader = Zeitwerk::Loader.new
    Dir["#{dir}/{,events/,billing/}app/*"].each { |path| loader.push_dir(path) }
    loader.ignore(reopened)
    loader.setup
    reopened.each { |file| Kernel.load(file) }
    loader.eager_load
    {"" => ActiveRecord::Base, "billing/" => BillingDb}.each do |side, db|
      Dir["#{dir}/#{side}db/migrate/*.rb"].each do |file|
        Kernel.load(file)
        File.basename(file, ".rb").sub(/\A\d+_/, "").camelize.constantize.new.exec_migration(db.connection, :up)
      end
    end
    ENV["BILLING_URL"] = "http://127.0.0.1:#{WebServer.run(billing_routes)}" if Dir.exist?("#{dir}/billing")
  end

  # 決済サービスのルーティング。予約アプリとは別のポートで待ち受ける。
  def self.billing_routes
    ActionDispatch::Routing::RouteSet.new.tap do |routes|
      routes.draw do
        post "/refunds", to: "refunds#create"
        post "/summaries", to: "summaries#create"
      end
    end
  end
end

VERSIONS = {ruby: RUBY_VERSION, rails: Rails.version, puma: Puma::Const::VERSION, rspec: RSpec::Core::Version::STRING,
            mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()")}.freeze
