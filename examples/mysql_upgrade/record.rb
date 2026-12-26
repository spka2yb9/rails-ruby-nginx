# frozen_string_literal: true

# 同じスキーマとテストを、MySQL 8.0と8.4で実行する。3つの段階で直しながら、MySQL Shellの検査の結果も記録する。
require "bundler/setup"
require "active_record"
require "json"
require "open3"
require_relative "enrollment"
require_relative "schema"
require_relative "make_course_code_unique"

SERVERS = {"8.0" => ENV.fetch("OLD_PORT").to_i, "8.4" => ENV.fetch("LAB_PORT").to_i}
STAGES = {as_is: {unique: false, rewritten: false}, indexed: {unique: true, rewritten: false}, fixed: {unique: true, rewritten: true}}
ActiveRecord.default_timezone = :utc

def connect(version, database = "courses_app")
  ActiveRecord::Base.establish_connection(adapter: "mysql2", host: "127.0.0.1", port: SERVERS[version], username: "root", password: ENV["LAB_PASSWORD"], database:)
end
def message(error) = error.message.lines.first.strip.sub(/\AMysql2::Error: /, "").sub(/ at line \d+\z/, "")

TESTS = {
  "受講を申し込める" => ->(_) { Enrollment.create!(member_id: 1, course_code: "STAR01", applied_at: Time.utc(2027, 7, 1)) },
  "講座ごとの申し込み数を数える" => ->(_) { Enrollment.group(:course_code).count == {"STAR01" => 4, "BIRD01" => 1} or raise "件数が違う" },
  "選考を通過した人数を数える" => ->(app) { app.passed_counts == {"STAR01" => 2} or raise "人数が違う" }
}.freeze

def run(version, stage)
  connect(version, nil)
  ActiveRecord::Base.connection.execute("DROP DATABASE IF EXISTS courses_app")
  ActiveRecord::Base.connection.execute("CREATE DATABASE courses_app")
  connect(version)
  begin
    define_tables(unique: stage[:unique])
  rescue ActiveRecord::StatementInvalid => error
    return {schema: message(error), tests: []}
  end
  [Course, Member, Enrollment].each(&:reset_column_information)
  Course.insert_all!([{code: "STAR01", title: "星図を読む"}, {code: "BIRD01", title: "野鳥の観察"}])
  Member.insert_all!((1..4).map { |i| {email: "member#{i}@example.test", name: "受講者#{i}"} })
  Enrollment.insert_all!([[1, "STAR01", true], [2, "STAR01", true], [3, "STAR01", false], [4, "BIRD01", false]]
    .map { |member_id, course_code, qualify| {member_id:, course_code:, qualify:, applied_at: Time.utc(2027, 6, 1)} })
  app = stage[:rewritten] ? Rewritten : Enrollment
  tests = TESTS.map do |name, test|
    test.(app)
    {name:, error: nil}
  rescue ActiveRecord::StatementInvalid => error
    {name:, error: message(error)}
  end
  {schema: nil, tests:}
end

# 検査は、テーブルとユーザーを調べる。アプリのコードに書いたSQLは調べない。
def check
  out, = Open3.capture2e(
    "docker", "run", "--rm", "--network", "container:#{ENV.fetch("OLD_CONTAINER")}", "--entrypoint", "mysqlsh", "mysql:8.4", "--no-wizard",
    "root:#{ENV["LAB_PASSWORD"]}@127.0.0.1:3306", "--", "util", "checkForServerUpgrade", "--targetVersion=8.4", "--outputFormat=JSON"
  )
  result = JSON.parse(out[out.index("{")..])
  found = result["checksPerformed"].flat_map do |c|
    (c["detectedProblems"] || []).map { |p| {check: c["id"], title: c["title"], level: p["level"], object: p["dbObject"], text: p["description"]} }
  end
  {checks: result["checksPerformed"].size, errors: result["errorCount"], found:}
end

# 外部キーが使っているインデックスを、先に削除した場合と、新しいインデックスを追加してから削除した場合
def change_index
  connect("8.0")
  removed = begin
    ActiveRecord::Base.connection.remove_index(:courses, :code)
    nil
  rescue ActiveRecord::StatementInvalid => error
    message(error)
  end
  ActiveRecord::Migration.suppress_messages { MakeCourseCodeUnique.migrate(:up) }
  {remove_first: removed, indexes: ActiveRecord::Base.connection.indexes(:courses).map { |i| {name: i.name, unique: i.unique} }}
end

data = {ruby: RUBY_VERSION, rails: ActiveRecord.version.to_s}
data[:shell] = Open3.capture2e("docker", "run", "--rm", "--entrypoint", "mysqlsh", "mysql:8.4", "--version").first[/Ver ([\d.]+)/, 1]
data[:versions] = SERVERS.keys.to_h { |v| connect(v, nil); [v, ActiveRecord::Base.connection.select_value("SELECT VERSION()")] }
connect("8.0", nil)
ActiveRecord::Base.connection.execute("CREATE USER 'courses'@'%' IDENTIFIED WITH mysql_native_password BY '#{ENV["LAB_PASSWORD"]}'")
data[:stages] = STAGES.to_h do |name, stage|
  if name == :fixed
    connect("8.0", nil)
    ActiveRecord::Base.connection.execute("ALTER USER 'courses'@'%' IDENTIFIED WITH caching_sha2_password BY '#{ENV["LAB_PASSWORD"]}'")
  end
  runs = SERVERS.keys.to_h { |version| [version, run(version, stage)] }
  result = {runs:, check:}
  data[:migration] = change_index if name == :as_is
  [name, result]
end
sql = Rewritten.passed_counts && Enrollment.where(qualify: true).group(:course_code).select("COUNT(*)", :course_code).to_sql
data[:generated] = sql
File.write(File.join(__dir__, "records.json"), JSON.pretty_generate(data) + "\n")
puts JSON.pretty_generate(data)
