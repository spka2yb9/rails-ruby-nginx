# frozen_string_literal: true

# app/ のRailsアプリを、このプロセスに読み込む。空のデータベースにテーブルを作り、10万件の予約を用意する。
require "securerandom"
require "tmpdir"
ENV["RAILS_ENV"] = "staging"
ENV["BUNDLE_GEMFILE"] = File.expand_path("app/Gemfile", __dir__)
ENV["SECRET_KEY_BASE"] ||= SecureRandom.hex(64)
WORK = Dir.mktmpdir("booking-export-")
ENV["STORAGE_ROOT"] ||= File.join(WORK, "storage")
ENV["MAIL_DIR"] ||= File.join(WORK, "mails")
OWNER = Process.pid
at_exit { FileUtils.remove_entry(WORK) if Process.pid == OWNER }
require_relative "app/config/application"
Rails.application.configure do
  config.logger = Logger.new(IO::NULL)
  config.hosts.clear
  config.action_controller.allow_forgery_protection = false
end
require_relative "app/config/environment"

abort "実行記録を作るときは、空のデータベースを使ってください" unless ActiveRecord::Base.lease_connection.tables.empty?
ActiveRecord::Migration.verbose = false
ActiveRecord::Schema.define do
  create_table :accounts do |t|
    t.string :email, null: false, index: {unique: true}
    t.string :password_digest, null: false
  end
  create_table :logins do |t|
    t.references :account, null: false, foreign_key: true
    t.datetime :expires_at, null: false
  end
  create_table :events do |t|
    t.references :organizer, null: false, foreign_key: {to_table: :accounts}
    t.string :title, null: false
    t.datetime :starts_at, null: false
  end
  create_table :reservations do |t|
    t.references :event, null: false, foreign_key: true
    t.references :account, null: false, foreign_key: true
    t.string :name, null: false
    t.string :status, null: false, default: "confirmed"
    t.string :note
    t.datetime :created_at, null: false
  end
  #region table
  create_table :booking_exports do |t|
    t.references :account, null: false, foreign_key: true
    t.json :event_ids, null: false
    t.string :state, null: false, default: "requested"
    t.integer :total, null: false
    t.integer :written, null: false, default: 0
    t.timestamps
  end
  #endregion
  #region resume
  add_column :booking_exports, :last_id, :bigint, null: false, default: 0
  #endregion
end
load Dir[File.join(Gem.loaded_specs["activestorage"].full_gem_path, "db/migrate/*create_active_storage_tables.rb")].first
CreateActiveStorageTables.migrate(:up)

PASSWORD = SecureRandom.hex(12)
HOST, NEXT_HOST, GUEST = 4, 5, 1
FAMILY = %w[伊藤 青木 森 岡田 高橋 小林 石井 前田 藤田 長谷川].freeze
GIVEN = %w[葵 光 遥 湊 蓮 凛 陽菜 悠真 結衣 大和].freeze
NOTES = ["双眼鏡を借りたいです。", nil, "当日は車で行きます。駐車場はありますか。", nil, "子どもと2人で参加します。", nil, "土星の輪を見たいです。", nil].freeze

def insert(model, rows) = rows.each_slice(5_000) { |slice| model.insert_all!(slice) }

# 主催者ごとに、昨年度のイベント250件と予約を用意する。会員ID 4の予約は10万件、11は1万件、12は1,000件。
SIZES = {HOST => 100_000, 11 => 10_000, 12 => 1_000}.freeze
def fill(sizes = SIZES)
  digest = BCrypt::Password.create(PASSWORD, cost: 4)
  insert(Account, (1..2_000).map { |id| {id:, email: "member#{id}@example.test", password_digest: digest} })
  first = 1_001
  sizes.each do |host, count|
    base = host * 1_000
    insert(Event, (0...250).map { |n| {id: base + n, organizer_id: host, title: "天体観測会 第#{n + 1}回", starts_at: Time.zone.local(2026, 4, 3, 19) + n.days} })
    rows = (0...count).lazy.map do |n|
      {id: first + n, event_id: base + n % 250, account_id: 1 + (n / 250 * 7 + n) % 2_000,
       name: "#{FAMILY[n % 10]} #{GIVEN[n / 10 % 10]}", status: (n % 12).zero? ? "cancelled" : "confirmed",
       note: NOTES[n % 8], created_at: Time.zone.local(2026, 3, 1) + n * 5}
    end
    insert(Reservation, rows)
    first += count
  end
end

def check(what, got, want)
  got == want or raise "#{what}が予想と違います\n　結果 #{got.inspect}\n　予想 #{want.inspect}"
end

# 別のプロセスを起動する。途中で例外が起きても、このプロセスが終わるときに必ず止める。
def launch(env, *command, log:)
  spawn(env, *command, out: log, err: log, close_others: true).tap { |pid| at_exit { halt(pid) } }
end

def halt(pid)
  return if Process.wait(pid, Process::WNOHANG)
  Process.kill(:TERM, pid)
  Process.wait(pid)
rescue Errno::ECHILD
  nil # すでに止めてある
end

def save(name, data)
  text = JSON.pretty_generate(data) + "\n"
  [ENV.fetch("LAB_PASSWORD"), ENV.fetch("SECRET_KEY_BASE"), PASSWORD, Dir.home, WORK, Socket.gethostname].each do |secret|
    raise "実行記録に残してはいけない値が含まれています" if text.include?(secret)
  end
  File.write(File.join(__dir__, name), text)
end
