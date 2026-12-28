# frozen_string_literal: true

require "bundler/setup"
require "active_support/all"
require "active_record"
require "json"
require "open3"
require "stringio"

CONFIG = {adapter: "mysql2", host: "127.0.0.1", port: ENV.fetch("LAB_PORT").to_i, username: "root", password: ENV.fetch("LAB_PASSWORD"),
          database: "rails_lab_recording", encoding: "utf8mb4"}.freeze
ActiveRecord::Base.establish_connection(CONFIG)
ActiveRecord::Schema.verbose = false
DB = ActiveRecord::Base.lease_connection

class Member < ActiveRecord::Base; end

class Tag < ActiveRecord::Base; end

ActiveRecord::Schema.define do
  old = "CHARSET=utf8mb3"
  create_table :members, options: old do |t|
    t.string :name, null: false
    t.text :note
  end
  create_table(:tags, options: old) { |t| t.string :name, null: false, index: {unique: true} }
  create_table(:rooms, options: "ROW_FORMAT=COMPACT #{old}") { |t| t.string :name, null: false }
  create_table(:courses, options: "CHARSET=utf8mb4") { |t| t.string :code, null: false, index: {unique: true} }
  create_table(:enrollments, options: old) { |t| t.string :course_code, null: false, index: true }
end

def attempt
  yield
  nil
rescue ActiveRecord::StatementInvalid => e
  {class: e.class.name, message: e.message}
end

def read(name) = File.read(File.join(__dir__, name))
def columns = DB.select_rows(read("find_columns.sql")).sort

def note_column
  io = StringIO.new
  ActiveRecord::SchemaDumper.dump(ActiveRecord::Base.connection_pool, io)
  io.string[/create_table "members".*?^  end/m][/^ *(t\.text "note".*)$/, 1]
end

def save
  {plain: ["森 美咲", nil], emoji: ["森 美咲", "楽しみです🔭"], kanji: ["𠮷田 蓮", nil]}
    .transform_values { |(name, note)| attempt { Member.create!(name:, note:) } }
end

CONVERT = "CONVERT TO CHARACTER SET utf8mb4 COLLATE"
data = {ruby: RUBY_VERSION, rails: ActiveRecord::VERSION::STRING, mysql: DB.select_value("SELECT VERSION()")}
data[:before] = {save:, columns:, note: note_column}
data[:locked] = attempt { DB.execute("#{read("convert.sql").chomp.delete_suffix(";")}, LOCK=NONE") }
DB.execute(read("convert.sql"))
Member.reset_column_information
data[:after] = {save:, columns:, note: note_column}

# DBのデフォルトの文字コードが前のままだと、後で作るテーブルも utf8mb3 になる。
def new_table(name)
  DB.create_table(name) { |t| t.string :title, null: false }
  DB.select_value("SELECT character_set_name FROM information_schema.COLUMNS WHERE table_schema = DATABASE() AND table_name = '#{name}' AND column_name = 'title'")
end
DB.execute("ALTER DATABASE CHARACTER SET utf8mb3")
data[:new_table] = {before: new_table("photos")}
DB.execute("ALTER DATABASE CHARACTER SET utf8mb4")
data[:new_table][:after] = new_table("albums")
DB.drop_table("photos")

# database.yml の encoding が前のままだったとき。別のコネクションプールで接続する。
class OldConfig < ActiveRecord::Base
  self.abstract_class = true
  establish_connection(CONFIG.merge(encoding: "utf8"))
end

class OldMember < OldConfig
  self.table_name = "members"
end
data[:old_encoding] = attempt { OldMember.create!(name: "森 美咲", note: "楽しみです🔭") }

# 照合順序が変わると、別の値だった名前が同じ値になる。
%w[はは ぱぱ].each { |name| Tag.create!(name:) }
data[:found] = DB.select_rows(read("same_values.sql"))
data[:same_value] = attempt { DB.execute("ALTER TABLE tags #{CONVERT} utf8mb4_0900_ai_ci") }

# 前と同じ比べ方の utf8mb4_general_ci に変える。絵文字どうしは同じ値になる。
%w[labels stickers].each do |copy|
  DB.execute("CREATE TABLE #{copy} LIKE tags")
  DB.execute("INSERT INTO #{copy} SELECT * FROM tags")
end
class Label < ActiveRecord::Base; end
data[:general] = {error: attempt { DB.execute("ALTER TABLE labels #{CONVERT} utf8mb4_general_ci") }, names: Label.order(:id).pluck(:name)}
Label.create!(name: "🍣")
data[:general][:emoji] = attempt { Label.create!(name: "🍺") }

PAIRS = {kana: %w[はは ぱぱ], katakana: %w[すし スシ], emoji: %w[🍣 🍺], letters: %w[A a]}.freeze
data[:compare] = %w[utf8mb4_0900_ai_ci utf8mb4_general_ci utf8mb4_ja_0900_as_cs utf8mb4_ja_0900_as_cs_ks].to_h do |collation|
  [collation, PAIRS.transform_values { |(a, b)| DB.select_value("SELECT '#{a}' = '#{b}' COLLATE #{collation}") == 1 }]
end

# 同じ変更を pt-online-schema-change で実行する。
File.write(File.join(ENV.fetch("LAB_WORK"), "my.cnf"), "[client]\nuser=root\npassword=#{ENV.fetch("LAB_PASSWORD")}\nhost=127.0.0.1\n")
File.chmod(0o755, ENV.fetch("LAB_WORK"))
def tool(table, alter)
  out, status = Open3.capture2e("docker", "run", "--rm", "--network", "container:#{ENV.fetch("MYSQL_CONTAINER")}", "-v", "#{ENV.fetch("LAB_WORK")}:/etc/pt:ro",
                                "percona/percona-toolkit:3.7.2", "pt-online-schema-change", "--alter", alter, "--no-version-check", "--execute",
                                "F=/etc/pt/my.cnf,D=rails_lab_recording,t=#{table}")
  {status: status.exitstatus, last: out.force_encoding("UTF-8").lines(chomp: true).last.sub("rails_lab_recording", "app_production"), names: DB.select_values("SELECT name FROM #{table} ORDER BY id")}
end
data[:tool] = tool("tags", "#{CONVERT} utf8mb4_0900_ai_ci")
data[:general][:tool] = tool("stickers", "#{CONVERT} utf8mb4_general_ci")

# 行の形式が COMPACT のテーブル
DB.execute("CREATE UNIQUE INDEX by_name ON rooms (name)")
data[:compact] = attempt { DB.execute("ALTER TABLE rooms #{CONVERT} utf8mb4_0900_ai_ci") }
DB.execute("ALTER TABLE rooms #{CONVERT} utf8mb4_0900_ai_ci, ROW_FORMAT=DYNAMIC")

# 文字コードの違うカラムどうしの結合
ROWS = 20_000
DB.execute("SET SESSION cte_max_recursion_depth = #{ROWS}")
{courses: ["code", 20], enrollments: ["course_code", ROWS]}.each do |table, (column, count)|
  DB.execute("INSERT INTO #{table} (#{column}) WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < #{count}) SELECT CONCAT('C', i) FROM n")
end
def plan
  %w[courses enrollments].each { |table| DB.execute("ANALYZE TABLE #{table}") }
  DB.select_all("EXPLAIN SELECT COUNT(*) FROM courses JOIN enrollments ON enrollments.course_code = courses.code WHERE courses.id = 7").to_a.last.slice("type", "rows")
end
data[:join] = {rows: ROWS, mixed: plan}
DB.execute("ALTER TABLE enrollments #{CONVERT} utf8mb4_0900_ai_ci")
data[:join][:same] = plan

File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
