# frozen_string_literal: true

require "bundler"
require "json"
require "mysql2"
require "open3"
require "rspec"
require "securerandom"
require_relative "../intake/trial"

HERE = __dir__
ROOT = Dir.mktmpdir("upgrade-")
OWNER = Process.pid
at_exit { FileUtils.remove_entry(ROOT) if Process.pid == OWNER }
FileUtils.mkdir_p(File.join(ROOT, "config/initializers"))
LOG = File.join(ROOT, "test.log")
ENV.update("APP_ROOT" => ROOT, "SECRET" => SecureRandom.hex(64), "RAILS_ENV" => "test")

db = Mysql2::Client.new(host: "127.0.0.1", port: Integer(ENV.fetch("LAB_PORT")), username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording")
["CREATE TABLE accounts (id BIGINT AUTO_INCREMENT PRIMARY KEY, email VARCHAR(255) NOT NULL)",
 "CREATE TABLE events (id BIGINT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(255) NOT NULL, starts_at DATETIME(6) NOT NULL, archived_at DATETIME(6))",
 "CREATE TABLE reservations (id BIGINT AUTO_INCREMENT PRIMARY KEY, event_id BIGINT NOT NULL, account_id BIGINT NOT NULL, name VARCHAR(255) NOT NULL, entry_code VARCHAR(20) NOT NULL)",
 "INSERT INTO accounts VALUES (1, 'ito@example.test'), (2, 'aoki@example.test'), (3, 'alexandra@example.test')",
 "INSERT INTO events VALUES (7, '夜の天体観測会', '2027-08-21 10:00:00', NULL), (8, '星空&写真教室', '2027-09-18 04:00:00', NULL)",
 "INSERT INTO reservations VALUES (1, 7, 1, '伊藤', 'A001'), (2, 7, 2, '青木 葵', 'A002'), (3, 7, 3, 'アレクサンドラ・ヴァシリエヴナ', 'A003')"].each { |sql| db.query(sql) }

def ruby(script, input: "", **env)
  out, err, status = Open3.capture3(env.to_h { |k, v| [k.to_s.upcase, v] }, "ruby", File.join(HERE, script), stdin_data: input)
  raise err.lines.first(8).join unless status.success?
  JSON.parse(out, symbolize_names: true)
end

data = {ruby: RUBY_VERSION, rails: Gem.loaded_specs["rails"].version.to_s, mysql: db.query("SELECT VERSION() v").first["v"]}

# 警告の扱いとコードを変え、同じテストを実行する。
CODES = {before: [], labels: %w[labels], seat_map: %w[labels seat_map], done: %w[labels archive]}.freeze
data[:deprecations] = %w[log_all raise_all raise_fixed].flat_map do |setup|
  CODES.map do |code, names|
    File.write(LOG, "")
    examples = Trial.run(base: File.join(HERE, "reception"), spec: File.join(HERE, "spec/reception_spec.rb"), lib: "none/*.rb",
                         patches: names.map { |n| File.join(HERE, "changes/#{n}.diff") }, tags: code == :seat_map ? [] : %w[~seat_map]) do |dir|
      ENV["SETUP"] = setup
      require_relative "boot"
      load File.join(HERE, "app.rb")
      Dir[File.join(dir, "app/**/*.rb")].sort.each { |f| load f }
      RSpec.configuration.expect_with(:rspec) { |c| c.max_formatted_output_length = nil }
    end
    clean = ->(text) { text&.gsub(%r{/\S*?/trial-[^/]+/}, "") }
    {setup:, code:, examples: examples.map { |e| {**e, message: clean[e[:message]]} },
     log: clean[File.read(LOG)].lines.map(&:strip).reject(&:empty?)}
  end
end

# load_defaults を変えた場合と、7.0のまま新しい設定を1つずつ有効にした場合を比べる。
data[:defaults] = %w[7.0 7.1 8.0 8.1].map { |version| {version:, **ruby("operations.rb", defaults: version)} }
OPTIONS = File.readlines(File.join(HERE, "config/new_framework_defaults_7_1.rb"), chomp: true).reject { |l| l.empty? || l.start_with?("# ") }.freeze
initializer = File.join(ROOT, "config/initializers/new_framework_defaults_7_1.rb")
data[:options] = OPTIONS
data[:steps] = (0..OPTIONS.size).flat_map { |n| [*OPTIONS.each_index].combination(n).to_a }.map do |on|
  File.write(initializer, on.map { |i| OPTIONS[i] + "\n" }.join)
  {on:, **ruby("operations.rb", defaults: "7.0").slice(:rename, :callbacks, :readonly)}
end
File.delete(initializer)

# 設定ごとにログインのCookieを発行し、ほかの設定で読み取る。
SETTINGS = {old: ["6.1", ""], old_ready: ["6.1", "read_sha256"], new: ["7.0", ""], new_ready: ["7.0", "read_sha1"]}.freeze
cookies = SETTINGS.transform_values { |defaults, setup| ruby("sessions.rb", input: "{}", defaults:, setup:)[:cookie] }
data[:cookies] = SETTINGS.map { |name, (defaults, setup)| {reader: name, **ruby("sessions.rb", input: JSON.generate(cookies), defaults:, setup:)[:read]} }

# Gemfile.lock のRailsのバージョンを変え、教材用に用意した2件の脆弱性情報と照合する。
data[:audit] = %w[8.1.2 8.1.2.1 8.1.4.1].map do |version|
  Dir.mktmpdir do |dir|
    %w[Gemfile Gemfile.lock].each { |f| File.write(File.join(dir, f), File.read(File.join(HERE, f)).gsub(/8\.1\.2\b/, version)) }
    out, = Open3.capture2e("bundle-audit", "check", "--database", File.join(HERE, "advisories"), dir)
    {version:, output: out.strip}
  end
end

# Rubyのバージョンと Gemfile を変えて、同じスクリプトを実行する。
def apart(version, gemfile, *command)
  bin = File.expand_path("~/.rbenv/versions/#{version}/bin")
  raise "Ruby #{version} がありません" unless File.exist?(bin)
  Dir.mktmpdir do |dir|
    FileUtils.cp_r(File.join(File.dirname(gemfile), "."), dir)
    FileUtils.cp(gemfile, File.join(dir, "Gemfile"))
    Bundler.with_unbundled_env do
      env = {"PATH" => "#{bin}:/usr/bin:/bin", "BUNDLE_GEMFILE" => File.join(dir, "Gemfile")}
      yield env, dir if block_given?
      out, status = Open3.capture2e(env, *command, chdir: dir)
      {output: out.gsub(%r{/\S*/(?=bundled_gems\.rb)}, "").gsub(dir + "/", "").strip, status: status.exitstatus}
    end
  end
end
data[:badges] = %w[3.3.0 3.4.13].product(%w[before after]).map do |version, gemfile|
  got = apart(version, File.join(HERE, "badges/#{gemfile}.gemfile"), "bundle", "exec", "ruby", "badges.rb") do |env, dir|
    out, status = Open3.capture2e(env, "bundle", "install", "--local", chdir: dir)
    raise out unless status.success?
  end
  {ruby: version, gemfile:, **got}
end

# 次のRailsに対応していない架空のgemを追加し、依存関係を解決できるかを調べる。
data[:conflict] = apart(RUBY_VERSION, File.join(HERE, "label_printer/conflict.gemfile"), "bundle", "lock", "--local") do |_, dir|
  FileUtils.mkdir_p(File.join(dir, "label_printer"))
  FileUtils.cp(File.join(HERE, "label_printer/label_printer.gemspec"), File.join(dir, "label_printer"))
end

puts JSON.pretty_generate(data)
File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n")
