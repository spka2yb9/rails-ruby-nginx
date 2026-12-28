# frozen_string_literal: true

# 佐々木さん（会員ID 107）から「情報をすべて消してほしい」と頼まれたときに、消し方ごとに、名前が残る場所を調べる。
require "open3"
require_relative "app"
require_relative "personal_data_file"

CONTAINER = ARGV.fetch(0)
WORDS = ["佐々木", "sasaki@example.test"].freeze
MEMBERS = {101 => "aoki", 102 => "ito", 103 => "host", 105 => "mori", 107 => "sasaki", 108 => "hayashi"}.freeze
BOOKINGS = [
  [1, 101, "青木 葵", "双眼鏡を借りたい"], [2, 102, "伊藤", nil],
  [8, 107, "佐々木 遥", "林さんと2人で参加します"], [9, 108, "林", "佐々木さんと同じ班を希望します"],
  [12, 107, "佐々木 遥", "双眼鏡を借りたい"]
].freeze

def mysql(tool, *args, input: "")
  output, status = Open3.capture2({"MYSQL_PWD" => ENV.fetch("LAB_PASSWORD")}, "docker", "exec", "-i", "-e", "MYSQL_PWD", CONTAINER,
                                  tool, "-h127.0.0.1", "-urecorder", "--default-character-set=utf8mb4", *args, "rails_lab_recording", stdin_data: input)
  abort "#{tool} が失敗しました" unless status.success?
  output.force_encoding("UTF-8")
end

def prepare
  File.truncate(LOG_FILE, 0)
  ActiveRecord::Schema.verbose = false
  ActiveRecord::Schema.define do
    %i[booking_changes reservations logins events accounts].each { |name| drop_table name, if_exists: true }
    create_table(:accounts) { |t| t.string :email, null: false, index: {unique: true}; t.string :password_digest, null: false }
    create_table(:logins) { |t| t.references :account, foreign_key: true, null: false; t.datetime :expires_at, null: false }
    create_table(:events) { |t| t.string :title, null: false }
    create_table :reservations do |t|
      t.references :event, foreign_key: true, null: false
      t.references :account, foreign_key: true, null: false
      t.string :name, null: false
      t.text :note
      t.string :status, null: false, default: "confirmed"
    end
    create_table :booking_changes do |t|
      t.references :reservation, foreign_key: true, null: false
      t.references :actor, foreign_key: {to_table: :accounts}, null: false
      t.string :action, null: false
    end
  end
  digest = BCrypt::Password.create(SecureRandom.hex(18))
  Account.insert_all!(MEMBERS.map { |id, name| {id:, email: "#{name}@example.test", password_digest: digest} })
  Event.create!(id: 7, title: "夜の天体観測会")
  Login.create!(account_id: 107, expires_at: Time.zone.local(2027, 5, 10, 21))
  client = ActionDispatch::Integration::Session.new(BookingApp)
  BOOKINGS.each do |id, account_id, name, note|
    client.post "/events/7/reservations", params: {reservation: {id:, account_id:, name:, note:}}
    abort "予約を保存できませんでした" unless client.response.status == 201
    # 予約番号8は主催者が取り消し、その後で佐々木さんが申し込み直した
    change(8, 103) if id == 8
  end
end

def change(id, actor_id)
  Reservation.find(id).update!(status: "cancelled")
  BookingChange.create!(reservation_id: id, actor_id:, action: "cancelled")
end

# search.rb が表示した行
def found
  shown = StringIO.new
  $stdout = shown
  load "#{__dir__}/search.rb"
  shown.string.lines(chomp: true).sort
ensure
  $stdout = STDOUT
end

# テーブル、ログ、バックアップのどこに、佐々木さんの名前かメールアドレスがあるか
def places(backup)
  {
    columns: found,
    log: File.readlines(LOG_FILE, chomp: true).grep(Regexp.union(WORDS)),
    backup: backup.lines.grep(Regexp.union(WORDS)).map { |line| line[/INSERT INTO `(\w+)`/, 1] }.tally,
    changes: BookingChange.where(reservation_id: [8, 12]).order(:id).pluck(:reservation_id, :action, :actor_id),
    reservations: Reservation.where(id: [8, 12]).order(:id).map { |ticket| [ticket.id, ticket.name, ticket.status] },
    email: Account.find_by(id: 107)&.email
  }
end

def error_of
  yield
  nil
rescue ActiveRecord::ActiveRecordError => e
  {class: e.class.name, message: e.message}
end

def with_backup
  prepare
  backup = mysql("mysqldump", "--no-tablespaces", "--skip-extended-insert")
  # バックアップの後に、佐々木さんから頼まれた取り消しをする
  change(12, 107)
  yield backup
end

ways = {}
error = nil
before = with_backup { |backup| places(backup) }
ways[:row] = with_backup do |backup|
  error = error_of { Reservation.find(12).destroy! }
  BookingChange.where(reservation_id: 12).delete_all
  Reservation.find(12).destroy!
  places(backup)
end
ways[:account] = with_backup do |backup|
  BookingChange.where(reservation_id: [8, 12]).delete_all
  Reservation.where(account_id: 107).delete_all
  Login.where(account_id: 107).delete_all
  Account.find(107).destroy!
  places(backup)
end
files = restored = again = nil
ways[:list] = with_backup do |backup|
  account = Account.find(107)
  raw = [account, *Reservation.where(id: [8, 9, 12]).order(:id), *BookingChange.where(reservation_id: [8, 12]).order(:id)]
  files = {
    raw: raw.map { |row| {table: row.class.table_name, **row.attributes} },
    chosen: PersonalDataFile.new(account).to_h
  }
  files[:raw].first["password_digest"] = "#{account.password_digest[0, 7]}…"
  account.erase_personal_data!
  erased = places(backup)
  mysql("mysql", input: backup)
  restored = places(backup)[:columns]
  Account.find(107).erase_personal_data!
  again = places(backup)[:columns]
  erased
end
same_word = with_backup do
  error_of { [101, 102].each { |id| Account.find(id).update!(email: "削除済み") } }
end
# 開発環境へコピーする前に変える。名前とメールアドレスだけを変えた場合と、メモもNULLにした場合に、佐々木さんの名前が残る場所
copy = {}
with_backup do
  Account.find_each { |account| account.update_columns(email: "member-#{account.id}@example.invalid") }
  Reservation.find_each { |ticket| ticket.update_columns(name: "参加者#{ticket.id}") }
  copy[:names] = found
end
# 本文のコードは接続先の名前を確かめてから実行する。記録では、その名前だけを置き換える
def connected_to_database(name)
  ApplicationRecord.define_singleton_method(:connection_db_config) { Struct.new(:database).new(name) }
  yield
ensure
  ApplicationRecord.singleton_class.remove_method(:connection_db_config)
end
with_backup do
  connected_to_database("events") do
    load "#{__dir__}/anonymize.rb"
  rescue RuntimeError => e
    copy[:stopped] = e.message
  end
  copy[:untouched] = found
  connected_to_database("events_restore") { load "#{__dir__}/anonymize.rb" }
  copy[:all] = found
  copy[:accounts] = Account.order(:id).pluck(:id, :email)
  copy[:reservations] = Reservation.order(:id).pluck(:id, :name, :note, :status)
  copy[:logins] = Login.count
  copy[:login_ok] = Account.all.all? { |account| account.authenticate("practice-only") }
end
with_backup do
  ActiveRecord::Base.lease_connection.add_column :reservations, :phone, :string
end
output, = Open3.capture2e("bundle", "exec", "rspec", "spec/personal_data_spec.rb", chdir: __dir__)
failure = output[/(?<=Failure\/Error: ).*?reservations\.phone"/m].lines.map(&:strip).reject(&:empty?)
# ログに名前を書く今のコードと、予約番号だけを書くコードで、同じテストを実行する。rspec-rails は第52章の記録と同じGemfileから読み込む
gems = {"BUNDLE_GEMFILE" => File.expand_path("../flaky/Gemfile", __dir__)}
log_test = {written: nil, fixed: ""}.to_h do |way, name|
  prepare
  fixed = Dir.mktmpdir("log-spec-") do |dir|
    FileUtils.cp_r("#{__dir__}/spec", dir)
    code = File.read("#{__dir__}/app.rb")
    code = code.sub(' 名前=#{ticket.name}', name) || abort("ログの行が見つかりません") if name
    File.write("#{dir}/app.rb", code)
    Bundler.with_unbundled_env { Open3.capture2e(gems, "bundle", "exec", "rspec", "#{dir}/spec/log_spec.rb").first }
  end
  [way, {logged: fixed.lines(chomp: true).grep(/^\s+\+.*(?:佐々木|双眼鏡)/).map(&:strip), summary: fixed[/\d+ examples?, \d+ failures?/]}]
end

puts JSON.pretty_generate({
  rails: Rails.version, ruby: RUBY_VERSION,
  parameters: File.readlines(LOG_FILE, chomp: true).grep(/Parameters: /).last.strip,
  before:, error:, ways:, restored:, again:, files:, same_word:, copy:, failure:, log_test:
}).gsub(ENV.fetch("LAB_PASSWORD"), "")
