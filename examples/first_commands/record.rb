# frozen_string_literal: true

require "tmpdir"
require "fileutils"
require "json"
require "open3"
require "pty"
require "io/console"
require "mysql2"

ROOT = Dir.mktmpdir("first-commands-")
at_exit { FileUtils.remove_entry(ROOT) }
MIGRATION = "db/migrate/20270401090000_create_events.rb"
SQL = Mysql2::Client.new(host: "127.0.0.1", port: ENV.fetch("LAB_PORT"), username: "recorder", password: ENV.fetch("LAB_PASSWORD"),
                         database: "rails_lab_recording")

def restore
  FileUtils.rm_rf(Dir.glob("#{ROOT}/{*,.rspec}"))
  FileUtils.cp_r("#{__dir__}/app/.", ROOT)
  FileUtils.chmod("+x", "#{ROOT}/bin/rails")
  SQL.query("SHOW TABLES", as: :array).each { |(name)| SQL.query("DROP TABLE `#{name}`") }
end

def edit(path, from, to)
  file = "#{ROOT}/#{path}"
  File.write(file, File.read(file).sub(from) { to } .tap { |text| raise "#{path}に変更する行がありません" if text == File.read(file) })
end

# コマンドを実行し、実行した環境のパスと、毎回変わる時間を置き換える。
def run(command, env: {}, input: nil)
  output, status = Open3.capture2e({"NO_COLOR" => "1", "TERM" => "dumb", "DISABLE_SPRING" => "1"}.merge(env), command, chdir: ROOT, stdin_data: input)
  output = output.gsub(ROOT, "/night_sky").gsub(/\d+\.\d+ seconds?/, "0.1秒").gsub(/(?<=-> |\()\d+\.\d+s/, "0.02s").gsub(/^.*(warning|DEPRECATION).*\n/i, "")
  {command:, output: output.rstrip, ok: status.success?}
end

def columns = SQL.query("SHOW TABLES LIKE 'events'").none? ? [] : SQL.query("SHOW COLUMNS FROM events", as: :array).map(&:first)
def versions = SQL.query("SHOW TABLES LIKE 'schema_migrations'").none? ? [] : SQL.query("SELECT version FROM schema_migrations ORDER BY version", as: :array).map(&:first)

records = {}

# 第5章。同じspecを、コマンドとアプリのコードを変えて実行する。
commands = {
  all: "bundle exec rspec",
  documentation: "bundle exec rspec --format documentation",
  line: "bundle exec rspec spec/requests/notices_spec.rb:12"
}
records[:specs] = {complete: nil, missing: ["app/controllers/notices_controller.rb", %(    @schedule = "8月21日 19:00〜21:00"\n), ""]}.transform_values do |change|
  restore
  edit(*change) if change
  commands.transform_values { |command| run(command, env: {"RAILS_ENV" => "test"}) }
end

# 第6章。カラム名を間違えたマイグレーションを直す方法を、3台のPCで比べる。
wrong = -> { edit(MIGRATION, ":capacity", ":capasity") }
right = -> { edit(MIGRATION, ":capasity", ":capacity") }
rename = lambda do
  File.write("#{ROOT}/db/migrate/20270402090000_rename_capasity_to_capacity.rb", <<~RUBY)
    class RenameCapasityToCapacity < ActiveRecord::Migration[8.1]
      def change
        rename_column :events, :capasity, :capacity
      end
    end
  RUBY
end
migrate = "bin/rails db:migrate"
ways = {
  edit: {mine: [right, migrate], fix: right},
  rollback: {mine: ["bin/rails db:rollback", right, migrate], fix: right},
  add: {mine: [rename, migrate], fix: rename}
}
records[:migrations] = ways.transform_values do |way|
  {mine: way[:mine], applied: [way[:fix], migrate], pending: [way[:fix], migrate]}.to_h do |person, steps|
    restore
    wrong.call
    run(migrate) unless person == :pending
    before = columns
    logs = steps.filter_map { |step| step.is_a?(String) ? run(step) : (step.call && nil) }
    [person, {before:, logs:, columns:, versions:}]
  end
end

# 値を渡していないカラムがあるとき。
restore
run(migrate)
records[:missing] = run(%(bin/rails runner 'Event.create!(schedule: "未定", capacity: 1)'))[:output][/Mysql2::Error: .*\)$/]

# 適用の状況と、書き出された定義。
restore
wrong.call
run(migrate)
rename.call
records[:status] = [run("bin/rails db:migrate:status"), run(migrate) && run("bin/rails db:migrate:status")]
records[:schema] = File.read("#{ROOT}/db/schema.rb")

# 元に戻す方法を書いていないマイグレーション。
File.write("#{ROOT}/db/migrate/20270403090000_remove_schedule_from_events.rb", <<~RUBY)
  class RemoveScheduleFromEvents < ActiveRecord::Migration[8.1]
    def change
      remove_column :events, :schedule
    end
  end
RUBY
run(migrate)
records[:irreversible] = run("bin/rails db:rollback")

# 第6章。開発環境のDBを作り直す。本番環境とステージング環境のDBにも、同じコマンドを実行する。
ROOT_SQL = Mysql2::Client.new(host: "127.0.0.1", port: ENV.fetch("LAB_PORT"), username: "root", password: ENV.fetch("LAB_PASSWORD"))
ROOT_SQL.query("GRANT ALL ON `night\\_sky\\_%`.* TO recorder")
records[:rebuild] = %w[development production staging].to_h do |name|
  restore
  edit("config/database.yml", /^development:.*\z/m, %w[development test production staging].map { |e| "#{e}:\n  <<: *default\n  database: night_sky_#{e}\n" }.join)
  File.write("#{ROOT}/db/seeds.rb", <<~RUBY)
    Event.find_or_create_by!(title: "夜の天体観測会") do |event|
      event.schedule = "8月21日 19:00〜21:00"
      event.capacity = 2
    end
  RUBY
  File.write("#{ROOT}/config/environments/#{name}.rb", "Rails.application.configure { config.eager_load = false }\n") unless name == "development"
  env = {"RAILS_ENV" => name, "SECRET_KEY_BASE" => "dummy"}
  run("bin/rails db:create", env:)
  run(migrate, env:)
  rows = -> { ROOT_SQL.query("SELECT title FROM night_sky_#{name}.events ORDER BY id", as: :array).map(&:first) }
  ROOT_SQL.query("INSERT INTO night_sky_#{name}.events (title, schedule, capacity) VALUES ('画面の確認用', '未定', 1)")
  seed = run("bin/rails db:seed", env:)
  before = rows.call
  [name, {seed: seed[:ok], before:, reset: run("bin/rails db:reset", env:), after: rows.call}]
end

# 第7章。コンソールで1行ずつ実行する。
restore
run(migrate)
SQL.query("INSERT INTO events (id, title, schedule, capacity) VALUES (7, '夜の天体観測会', '8月21日 19:00〜21:00', 2), (8, '星空写真教室', '8月28日 18:00〜20:00', 6)")
expressions = [
  "Event.count", "Event.find(8)", "Event.find(8).title", "Event.find(99)",
  'Event.find_by(title: "星空写真教室")', 'Event.find_by(title: "音楽会")', 'Event.find_by(title: "音楽会").title',
  'Event.where(title: "星空写真教室")', 'Event.where(title: "音楽会")', 'Event.where(title: "星空写真教室").title',
  'Event.where(title: "星空写真教室").first.title'
]
# 端末と同じ表示にするため、疑似端末で起動し、プロンプトが出るたびに1行ずつ入力する。
def console(lines, options = "")
  prompt = /night-sky\(dev\)[:\d]*> \z/
  PTY.spawn({"TERM" => "dumb", "NO_COLOR" => "1"}, "bin/rails console #{options} -- --nocolorize --nomultiline --noautocomplete", chdir: ROOT) do |out, input, _pid|
    out.winsize = [50, 200]
    read = lambda do
      text = +""
      text << out.readpartial(4096).force_encoding("UTF-8") until text.scrub.gsub(/\e\[[\d;?]*[a-zA-Z]/, "").match?(prompt)
      text.scrub.gsub(/\e\[[\d;?]*[a-zA-Z]/, "").delete("\r").gsub(/\d+\.\d+ms/, "0.5ms").gsub(/0x\h{16}/, "0x000071a2").sub(prompt, "").strip
    end
    opening = read.call
    results = lines.to_h do |line|
      input.puts(line)
      [line, read.call.delete_prefix(line).strip]
    end
    input.puts("exit")
    return {opening:, results:}
  end
end
records[:console] = console(expressions)
capacity = -> { SQL.query("SELECT capacity FROM events WHERE id = 8", as: :array).first.first }
change = ["event = Event.find(8)", "event.update(capacity: 8)", "Event.find(8).capacity"]
records[:changes] = {sandbox: "--sandbox", console: ""}.transform_values do |options|
  result = console(change, options)
  sleep 1
  result.merge(after: capacity.call)
end

text = JSON.pretty_generate(records)
abort "記録に実行環境のパスが残っています" if text.match?(%r{/home/|/tmp/|#{Regexp.escape(ENV.fetch("LAB_PASSWORD"))}})
File.write("#{__dir__}/records.json", text + "\n")
puts records[:console][:opening], records[:console][:results].map { |k, v| "> #{k}\n#{v}\n\n" }, JSON.pretty_generate(records[:changes])
