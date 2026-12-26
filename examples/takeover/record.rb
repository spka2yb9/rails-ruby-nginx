# frozen_string_literal: true

# 引き継いだ受講管理アプリを調べるコマンドを実行し、出力を records.json に保存する。
require "fileutils"
require "json"
require "open3"
require "openssl"
require "socket"
require "time"
require "yaml"

HERE = __dir__
WORK, SERVER, DB_PORT, PASSWORD = ENV.values_at("WORK", "SERVER", "DB_PORT", "MYSQL_ROOT_PASSWORD")
REPO = File.join(WORK, "courses")
RESTORED = File.join(WORK, "restored")
ADVISORIES = File.join(WORK, "advisories")
NOW = Time.parse("2027-07-26T10:00:00+09:00")

def environment(database, env = {})
  {"DATABASE_URL" => "mysql2://root:#{PASSWORD}@127.0.0.1:#{DB_PORT}/#{database}", "BUNDLER_AUDIT_DB" => ADVISORIES,
   "GIT_TEST_DATE_NOW" => NOW.to_i.to_s, **env.transform_keys(&:to_s)}
end

def run(command, dir: REPO, database: "courses", ok: 0, **env)
  out, status = Open3.capture2e(environment(database, env), "bash", "-c", command, chdir: dir)
  raise "#{command}\n#{out}" unless status.exitstatus == ok
  out
end

# record.sh が起動したMySQLが、接続を受け付けるまで待つ。
def wait_for_mysql
  60.times do
    return if system("docker", "exec", "-e", "MYSQL_PWD=#{PASSWORD}", SERVER, "mysql", "-h", "127.0.0.1", "-u", "root", "-e", "SELECT 1", %i[out err] => File::NULL)
    sleep 0.5
  end
  raise "MySQLに接続できません"
end

def on_server(command, input = "")
  out, status = Open3.capture2e("docker", "exec", "-i", "-e", "MYSQL_PWD=#{PASSWORD}", SERVER, "bash", "-c", command, stdin_data: input)
  raise "#{command}\n#{out}" unless status.success?
  out
end

# この1年にファイルを変更した回数と、コミットメッセージ。新しい順に並べ、足りない分は最後のメッセージを使う。
CHANGES = {
  "app/models/selection.rb" => [23, "定員より1人多く選んでいたのを直す", "同じ時刻の申し込みは番号の順に選ぶ",
                                "去年の受講者を後にする条件を外す", "書類を出した人を先にする", "選考の条件を直す"],
  "config/locales/ja.yml" => [19, "案内の文を直す"],
  "app/views/enrollments/new.html.erb" => [11, "入力欄の説明を直す"],
  "app/models/enrollment.rb" => [8, "申し込みの集計を直す"],
  "Gemfile.lock" => [3, "gemを更新する"],
  "config/routes.rb" => [2, "使っていないURLを削除する"]
}.freeze

def commit(message, time)
  who = {NAME: "vendor", EMAIL: "dev@vendor.example", DATE: time.iso8601}
  env = who.flat_map { |key, value| %w[AUTHOR COMMITTER].map { |role| [:"GIT_#{role}_#{key}", value] } }.to_h
  run("git add -A && git commit -qm '#{message}'", **env)
end

# 2017年に作ったアプリを、この1年に変更した履歴にする。変更した回数だけ、ファイルの末尾の空行を1つずつ減らす。
def build_history
  finals = CHANGES.keys.to_h { |file| [file, File.read(File.join(REPO, file))] }
  write = ->(file, blank) { File.write(File.join(REPO, file), finals[file] + "\n" * blank) }
  CHANGES.each { |file, (times, *)| write[file, times] }
  run("git init -q -b main")
  commit("受講管理アプリを作る", Time.parse("2017-05-15T10:00:00+09:00"))
  steps = CHANGES.flat_map { |file, (times, *messages)|
    (1..times).map { |i| [340 * i / times, file, times - i, messages[[times - i, messages.size - 1].min]] }
  }
  steps.sort.each do |day, file, left, message|
    write[file, left]
    commit(message, Time.parse("2026-08-03T10:00:00+09:00") + day * 86_400)
  end
  raise "履歴の最後が、今のファイルと違います" unless finals.all? { |file, code| File.read(File.join(REPO, file)) == code }
end

def build_advisories
  YAML.load_file(File.join(HERE, "advisories.yml")).each do |row|
    folder = File.join(ADVISORIES, "gems", row["gem"])
    FileUtils.mkdir_p(folder)
    common = {"framework" => "rails", "date" => Date.new(2026, 11, 4), "url" => "https://github.com/rails/rails/security/advisories/GHSA-#{row["ghsa"]}",
              "patched_versions" => ["~> 8.0.5, >= 8.0.5.2", ">= 8.1.4.1"]}
    File.write(File.join(folder, "GHSA-#{row["ghsa"]}.yml"), row.merge(common).to_yaml)
  end
end

# 有効期間が100日の証明書を作り、443番ポートで接続を待つ。
def start_https
  key = OpenSSL::PKey::RSA.new(2048)
  cert = OpenSSL::X509::Certificate.new
  cert.version, cert.serial, cert.public_key = 2, 1, key.public_key
  cert.subject = cert.issuer = OpenSSL::X509::Name.parse("/CN=courses.example.com")
  cert.not_before, cert.not_after = Time.utc(2027, 5, 12), Time.utc(2027, 8, 19, 23, 59, 59)
  on_server("cat > /tmp/server.pem", key.to_pem + cert.sign(key, "SHA256").to_pem)
  system("docker", "exec", "-d", SERVER, "openssl", "s_server", "-accept", "443", "-cert", "/tmp/server.pem", "-www", exception: true)
  sleep 1
end

# 本番と同じ設定でPumaを起動し、/cable にWebSocketで接続したときの、レスポンスの1行目を返す。
def connect_to_cable(dir)
  port = TCPServer.open("127.0.0.1", 0) { |server| server.addr[1] }
  log = "#{dir}.log"
  env = environment("courses", RAILS_ENV: "production", SECRET_KEY_BASE_DUMMY: "1")
  pid = spawn(env, "bundle", "exec", "puma", "-b", "tcp://127.0.0.1:#{port}", chdir: dir, %i[out err] => log)
  100.times { File.exist?(log) && File.read(log).include?("Listening on") ? break : sleep(0.2) }
  TCPSocket.open("127.0.0.1", port) do |socket|
    socket.write("GET /cable HTTP/1.1\r\nHost: courses.example.com\r\nOrigin: https://courses.example.com\r\nX-Forwarded-Proto: https\r\n" \
                 "Connection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: #{["x" * 16].pack("m0")}\r\n\r\n")
    socket.gets.strip
  end
ensure
  Process.kill("TERM", pid)
  Process.wait(pid)
end

# コマンドは3つずつ並べて実行し、結果は書いた順に保存する。
JOBS = []
def later(into, key, &job) = JOBS << -> { into[key] = job.call }
DAYS = Hash.new { |days, day| days[day] = [] }
def record(day, cmd, server: false, **options)
  DAYS[day] << (entry = {cmd:, output: nil})
  later(entry, :output) { (server ? on_server(cmd) : run(cmd, **options)).chomp }
end

build_history
build_advisories
start_https
on_server("mkdir -p /etc/cron.d && cat > /etc/cron.d/courses", File.read(File.join(HERE, "server/courses.cron")))
wait_for_mysql
[
  -> { run("bin/rails db:create db:schema:load && bin/rails runner #{File.join(HERE, "seed.rb")}") },
  -> { run("bin/rails db:create db:schema:load", database: "courses_test", RAILS_ENV: "test") }
].map { |job| Thread.new(&job) }.each(&:join)
# バックアップを、別のDBに復元する。書類のファイルは、DBのバックアップに入っていない。
run("git clone -q . #{RESTORED}")
config = File.join(RESTORED, "config/application.rb")
File.write(config, File.read(config).sub("config.i18n", "config.action_cable.mount_path = nil\n    config.i18n"))
on_server("mysql -u root -e 'CREATE DATABASE restored' && mysqldump -u root --single-transaction courses | mysql -u root restored")

record 3, "openssl s_client -connect courses.example.com:443 </dev/null 2>/dev/null | openssl x509 -noout -enddate", server: true
record 3, "git grep -n vendor.example"
record 4, "cat .ruby-version"
record 4, "grep '^    rails (' Gemfile.lock"
record 4, "bundle-audit check | grep '^Solution:' | sort | uniq -c"
record 5, "grep 'unique: true' db/schema.rb"
record 5, %q(bin/rails runner 'puts Enrollment.group(:member_id, :course_code).having("COUNT(*) > 1").count.size')
record 6, "git log --since=1.year --name-only --pretty=format: | grep . | sort | uniq -c | sort -rn | head -n 5"
record 6, "git log --since=1.year --format=%s -- app/models/selection.rb | head -n 4"
record 6, "git ls-files spec"
record 7, "cat /etc/cron.d/courses", server: true
record 7, "git grep -n send_roster", ok: 1
restored = {dir: RESTORED, database: "restored"}
count_files = "bin/rails runner 'p Document.all.count { |d| File.exist?(d.path) }'"
record 8, "bin/rails runner 'p [Member, Enrollment, Document].map(&:count)'", **restored
record 8, count_files, **restored
record 9, "bundle exec rspec | tail -n 7", database: "courses_test"
record 9, "git ls-files .github"
record 9, "cat docs/deploy.md"

production, cable, versions = {rows: nil, files: nil}, {default: nil, disabled: nil}, {}
later(production, :rows) { run("bin/rails runner 'p [Member, Enrollment, Document].map(&:count)'").chomp }
later(production, :files) { run(count_files).chomp.to_i }
later(cable, :default) { connect_to_cable(REPO) }
later(cable, :disabled) { connect_to_cable(RESTORED) }
later(versions, :all) { run(%q(bin/rails runner 'puts [RUBY_VERSION, Rails.version, ActiveRecord::Base.connection.select_value("SELECT VERSION()")]')).split }
JOBS.each_slice(3) { |jobs| jobs.map { |job| Thread.new(&job) }.each(&:join) }

data = {versions: %i[ruby rails mysql].zip(versions[:all]).to_h, days: DAYS, production:, cable:}
text = JSON.pretty_generate(data) + "\n"
raise "マシンのパスが残っています" if text.include?(WORK) || text.include?(Dir.home)
File.write(File.join(HERE, "records.json"), text)
puts text
