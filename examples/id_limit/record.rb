# frozen_string_literal: true

# 第43章の「古いテーブルに外部キー制約を追加する」と、第83章の「int の id を使い切る前に変える」。bash record.sh id_limit で実行する。
# Rails 5.0の書き方のマイグレーションでテーブルを作り、今の書き方で作ったカラムとの違いと、上限に達したときのエラーを記録する。
require "bundler/setup"
require "active_support/all"
require "active_record"
require "json"

ActiveRecord::Base.establish_connection(adapter: "mysql2", host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "root",
                                        password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording", encoding: "utf8mb4")
DB = ActiveRecord::Base.lease_connection
ActiveRecord::Migration.verbose = false

def migrate(version, &) = Class.new(ActiveRecord::Migration[version]) { define_method(:change, &) }.new.migrate(:up)
def attempt
  yield
  nil
rescue ActiveRecord::ActiveRecordError, ActiveModel::RangeError => e
  {class: e.class.name, message: e.message.gsub(/fk_rails_\h+|`#sql-\w+`/) { |s| s.start_with?("`") ? "`…`" : s }}
end
def types = DB.select_rows("SELECT CONCAT(TABLE_NAME, '.', COLUMN_NAME), COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME IN ('id', 'event_id') AND TABLE_NAME IN ('events', 'photos', 'guide_assignments') ORDER BY TABLE_NAME, COLUMN_NAME DESC").to_h

class Event < ActiveRecord::Base; end
class GuideAssignment < ActiveRecord::Base; end
class Photo < ActiveRecord::Base; belongs_to :event; end

# 前からあるテーブル。写真のテーブルには外部キー制約がなく、削除したイベントの行が残っている。
migrate(5.0) do
  create_table(:events) { |t| t.string :title }
  create_table(:photos) { |t| t.integer :event_id; t.string :file_name }
end
DB.execute("INSERT INTO events (id, title) VALUES (7, '夜の天体観測会'), (8, '写真教室')")
DB.execute("INSERT INTO photos (event_id, file_name) VALUES (7, 'saturn.jpg'), (10, 'moon.jpg')")
result = {rails: ActiveRecord.version.to_s, mysql: DB.select_value("SELECT VERSION()"), old: types}

# 新しいテーブルから参照する
result[:mismatch] = attempt { migrate(8.1) { create_table(:guide_assignments) { |t| t.references :event, null: false, foreign_key: true } } }
result[:table_left] = DB.table_exists?(:guide_assignments)
migrate(8.1) { create_table(:guide_assignments) { |t| t.references :event, type: :integer, null: false, foreign_key: true } }
result[:matched] = types

# すでにあるテーブルに、カラムと制約を追加する
migrate(8.1) { create_table(:guides) { |t| t.string :name } }
result[:add] = attempt { migrate(8.1) { add_reference :guides, :event, foreign_key: true } }
result[:add_left] = {column: DB.column_exists?(:guides, :event_id), index: DB.index_exists?(:guides, :event_id)}
result[:add_again] = attempt { migrate(8.1) { add_reference :guides, :event, type: :integer, foreign_key: true } }

# 参照先のない行がある
result[:orphan] = attempt { migrate(8.1) { add_foreign_key :photos, :events } }
result[:orphans] = Photo.where.missing(:event).pluck(:id, :event_id)
Photo.where.missing(:event).destroy_all
result[:orphan_removed] = attempt { migrate(8.1) { add_foreign_key :photos, :events } }

# 上限に近づける。行は3件のままでも、次の番号は進んでいる。
DB.execute("ALTER TABLE events AUTO_INCREMENT = 2147483647")
DB.execute("SET SESSION information_schema_stats_expiry = 0")
USED = File.read("#{__dir__}/used.sql")
result[:schema] = StringIO.new.tap { |out| ActiveRecord::SchemaDumper.dump(ActiveRecord::Base.connection_pool, out) }.string[/create_table "events".*/].sub(/ charset: .+?,(?= force)/, "")
result[:last] = Event.create!(title: "最後の番号").id
DB.execute("ANALYZE TABLE events, photos, guide_assignments, guides")
result[:used] = DB.select_all(USED).to_a
result[:count] = Event.count
result[:over] = attempt { Event.create!(title: "保存できない") }

# bigint に変える
result[:change_with_key] = attempt { migrate(8.1) { change_column :events, :id, :bigint } }
GuideAssignment.columns_hash
migrate(8.1) do
  remove_foreign_key :guide_assignments, :events
  remove_foreign_key :photos, :events
  change_column :guide_assignments, :event_id, :bigint
  change_column :photos, :event_id, :bigint
  change_column :events, :id, :bigint
  add_foreign_key :guide_assignments, :events
  add_foreign_key :photos, :events
end
result[:changed] = types
result[:extra] = DB.select_value("SELECT EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'events' AND COLUMN_NAME = 'id'")
result[:null] = DB.columns(:guide_assignments).find { |c| c.name == "event_id" }.null
# 変更の前からカラムの型を覚えているプロセスは、再起動するまで保存できない。INSERT は取り消される。
before = Event.count
result[:stale] = attempt { Event.create!(title: "再起動の前") }
result[:stale_rows] = Event.count - before
Event.reset_column_information
result[:next] = Event.create!(title: "再起動の後").id
result[:stale_child] = attempt { GuideAssignment.create!(event_id: result[:next]) }
GuideAssignment.reset_column_information
result[:reloaded] = GuideAssignment.create!(event_id: result[:next]).event_id

File.write("#{__dir__}/records.json", JSON.pretty_generate(result) + "\n")
