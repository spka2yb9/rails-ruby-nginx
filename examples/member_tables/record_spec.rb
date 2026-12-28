# frozen_string_literal: true

# 第13章と第16章の本文に載せたマイグレーションとモデルの確認。第12章までのテーブルに予約が1件ある状態から始める。JSONは作らない。
require "active_record"
require "rspec"

ActiveRecord::Base.establish_connection(
  adapter: "mysql2", host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")),
  username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"
)
ActiveRecord::Base.belongs_to_required_by_default = true # 新しいRailsアプリと同じ設定
ActiveRecord::Migration.verbose = false
FOLDERS = ["#{__dir__}/../event_editor/app/db/migrate", "#{__dir__}/db/migrate"].freeze
def migrate(version) = ActiveRecord::MigrationContext.new(FOLDERS).migrate(version)
def undo(steps) = ActiveRecord::MigrationContext.new(FOLDERS).rollback(steps)
DB = ActiveRecord::Base.lease_connection

class Account < ActiveRecord::Base
  has_many :reservations
  has_many :hosted_events, class_name: "Event", foreign_key: :organizer_id
end

class Event < ActiveRecord::Base
  belongs_to :organizer, class_name: "Account", optional: true
end

class Reservation < ActiveRecord::Base
  belongs_to :event
  belongs_to :account, optional: true
  has_many :changes_log, class_name: "BookingChange"
end

class BookingChange < ActiveRecord::Base
  belongs_to :reservation
  belongs_to :actor, class_name: "Account"
end

RSpec.describe "会員と変更履歴のテーブル", order: :defined do
  it "予約が登録されているテーブルに、会員IDのカラムを追加できる" do
    migrate(20270409000000)
    DB.execute("INSERT INTO events (title, capacity, starts_at, ends_at) VALUES ('夜の天体観測会', 3, '2027-08-21 10:00:00', '2027-08-21 12:00:00')")
    DB.execute("INSERT INTO reservations (event_id, name) VALUES (1, '青木')")
    migrate(20270410000000)
    [Event, Reservation].each(&:reset_column_information)
    expect(Reservation.first).to have_attributes(name: "青木", account_id: nil)
    expect(Event.first.organizer).to be_nil
  end

  it "会員IDのない予約も、optional: true があれば名前を直せる" do
    Reservation.first.update!(name: "青木 葵")
    stub_const("StrictReservation", Class.new(Reservation) { self.table_name = "reservations" })
    StrictReservation.belongs_to :account
    expect { StrictReservation.first.update!(name: "青木") }.to raise_error(ActiveRecord::RecordInvalid, /Account must exist/)
  end

  it "同じメールアドレスのアカウントは2つ作れない" do
    aoki = Account.create!(email: "aoki@example.test", password_digest: "x")
    expect { Account.create!(email: "aoki@example.test", password_digest: "x") }.to raise_error(ActiveRecord::RecordNotUnique)
    Reservation.first.update!(account: aoki)
    Event.first.update!(organizer: aoki)
    expect(aoki.reservations.sole.name).to eq("青木 葵")
    expect(aoki.hosted_events.sole.organizer).to eq(aoki)
  end

  it "登録済みの予約は、予約中になる" do
    migrate(20270411000000)
    Reservation.reset_column_information
    expect(Reservation.first.status).to eq("confirmed")
  end

  it "変更履歴を保存でき、操作した人がいない履歴は保存できない" do
    migrate(20270411010000)
    BookingChange.reset_column_information
    ticket = Reservation.first
    ticket.changes_log.create!(action: "renamed", actor_id: ticket.account_id)
    expect(ticket.changes_log.sole.actor).to eq(ticket.account)
    expect { ticket.changes_log.create!(action: "renamed") }.to raise_error(ActiveRecord::RecordInvalid)
  end

  it "関連付けの名前を changes にすると例外が発生する" do
    expect { Class.new(ActiveRecord::Base) { has_many :changes, class_name: "BookingChange" } }
      .to raise_error(ArgumentError, /association named changes/)
  end

  it "3つのマイグレーションを取り消せる" do
    undo(3)
    expect(DB.tables).not_to include("accounts", "logins", "booking_changes")
    expect(DB.columns("reservations").map(&:name)).not_to include("account_id", "status")
  end
end
