# frozen_string_literal: true

require_relative "../guide_assignments/defaults"
require_relative "../member_setup"
require_relative "../guide_assignments/row_log"

class ApplicationRecord < ActiveRecord::Base
  self.abstract_class = true
end

DB = ActiveRecord::Base.lease_connection
ActiveRecord::Migration.verbose = false
Object.send(:remove_const, :Event)
MemberApp.routes.draw { resources :events }

# この章で使うイベント。開催方法ごとの項目は、方法ごとに別の場所へ保存する。
VENUES = {
  7 => {title: "夜の天体観測会", at: "2027-08-21 19:00", place: "公園の東口", rain_contact: "メール"},
  8 => {title: "写真教室", at: "2027-08-28 13:00", place: "公民館", rain_contact: "電話"}
}.freeze
STREAMS = {
  21 => {title: "オンライン星空案内", at: "2027-09-04 20:00", join_url: "https://meet.example/a1", recording_until: "2027-09-30"},
  22 => {title: "望遠鏡の選び方", at: "2027-09-18 20:00", join_url: "https://meet.example/b2", recording_until: "2027-10-15"}
}.freeze

# ファイルを読み込んでブロックを実行し、終わったら定義したクラスを取り除く。
def load_files(files)
  known = Object.constants
  files.each { load _1 }
  yield(Object.constants - known)
ensure
  (Object.constants - known).each { Object.send(:remove_const, _1) }
end

# event.rb を最初に読み込む。子クラスが継承するため。
def models(dir) = Dir[File.join(dir, "*.rb")].sort_by { [File.basename(_1) == "event.rb" ? 0 : 1, _1] }

def migrate(*files)
  files.each { |file| load_files([file]) { |names| Object.const_get(names.first).migrate(:up) } }
  ActiveRecord::Base.connection_pool.schema_cache.clear!
end

# title と starts_at だけの events を作り直す。ほかのカラムは記録に使わない。
def fresh_events
  DB.disable_referential_integrity do
    (DB.tables - %w[accounts logins]).each { DB.drop_table(_1) }
  end
  DB.create_table(:events) do |t|
    t.string :title, null: false
    t.datetime :starts_at, null: false
  end
  ActiveRecord::Base.connection_pool.schema_cache.clear!
end

def insert(table, values)
  DB.execute("INSERT INTO #{table} (#{values.keys.join(", ")}) VALUES (#{values.values.map { DB.quote(_1) }.join(", ")})")
end

def basics(id, event) = {id:, title: event[:title], starts_at: Time.zone.parse(event[:at]).utc.to_fs(:db)}
VENUE_KEYS = %i[place rain_contact].freeze
STREAM_KEYS = %i[join_url recording_until].freeze
