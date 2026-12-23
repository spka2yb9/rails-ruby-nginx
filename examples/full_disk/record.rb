# frozen_string_literal: true

# app02 の代わりの環境の中で実行し、ディスクの容量が不足する前後の動作を記録する。
require "digest"
require "json"
require "fileutils"
require "net/http"
require "open3"
require "mysql2"
require "securerandom"

SHARED = "/srv/events/shared"
LOG = "#{SHARED}/log/production.log"
WORK = ENV.fetch("LAB_WORK")
JOURNAL = "#{WORK}/journal.log"
ENV["MAP_SERVICE_URL"] = "http://127.0.0.1:9393"
ENV["RAILS_LOG_FILE"] = LOG
# Pumaを起動し直しても、同じCookieを使えるようにする。
ENV["LAB_SECRET"] = SecureRandom.hex(64)
DB = Mysql2::Client.new(host: "127.0.0.1", port: ENV["LAB_PORT"].to_i, username: "recorder", password: ENV["LAB_PASSWORD"],
                        database: "rails_lab_recording")

def sh(command) = Open3.capture2e("bash", "-c", command).first.strip
def wait(what)
  deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + 20
  until (value = yield)
    abort "タイムアウトしました　#{what}\n#{sh("tail -20 #{JOURNAL}")}" if Process.clock_gettime(Process::CLOCK_MONOTONIC) > deadline
    sleep 0.05
  end
  value
end

def start(level = "info")
  @puma = spawn({"RAILS_LOG_LEVEL" => level}, "bundle", "exec", "puma", "-C", "full_disk/puma.rb", "full_disk/config.ru",
                out: [JOURNAL, "a"], err: %i[child out])
  wait("Puma") { get("/up", 9392) == 200 rescue nil }
end

def stop
  Process.kill(:TERM, @puma)
  Process.wait(@puma)
end

def request(kind, path, port = 9394, cookie: nil, body: nil)
  Net::HTTP.start("127.0.0.1", port, read_timeout: 10) do |http|
    http.request(kind.new(path, {"Cookie" => cookie}.compact).tap { |r| r.set_form_data(body) if body })
  end
end
def get(path, port = 9394, **) = request(Net::HTTP::Get, path, port, **).code.to_i
def login(id) = (@cookies ||= {})[id] ||= request(Net::HTTP::Post, "/login/#{id}", 9392)["set-cookie"][/\A[^;]+/]
def book(id) = request(Net::HTTP::Post, "/events/12/reservations", cookie: login(id), body: {name: "参加者#{id}"})
def used = sh("df --output=pcent /srv").lines.last.strip
def size(path) = File.exist?(path) ? File.size(path) : nil
def lines(path) = File.exist?(path) ? File.foreach(path).count : 0

# /srv の残りを、同じ行の繰り返しで埋める。
def fill(path = LOG)
  line = "#{'x' * 199}\n"
  File.open(path, "a") { |f| loop { f.syswrite(line * 500) } }
rescue Errno::ENOSPC
  nil
end
# 毎回変わる値を、同じ桁数の値に置き換える。記録に使ったディレクトリも取り除く。
def plain(line)
  line.gsub(/\h{8}(-\h{4}){3}-\h{12}/, "7f3c1a90-5d2e-4b8a-9c41-0e6b2d8f5a17").gsub(/\d+(\.\d+)?ms/, "1.0ms")
      .gsub("#{Dir.pwd}/full_disk/views/", "").gsub(/for 127\.0\.0\.1 at .+/, "for 127.0.0.1 at 2027-07-10 12:00:00 +0900")
end

# 前の実行で残ったファイルを削除し、Pumaを起動した直後の状態にする。
def reset(level = "info")
  FileUtils.rm_rf("/srv/events")
  FileUtils.mkdir_p(["#{SHARED}/log", "#{SHARED}/tmp/maps"])
  FileUtils.touch(LOG)
  File.write(JOURNAL, "")
  start(level)
end

map = spawn("ruby", "full_disk/map_server.rb", "9393")
system({"RAILS_LOG_FILE" => File::NULL}, "bundle", "exec", "ruby", "-r", "./measure_app/app", "-e", <<~RUBY, exception: true)
  EventsApp.initialize!
  LabTables.create
  ActiveRecord::Schema.define { add_column :events, :place, :string }
  LabTables.fill(members: 60)
  Event.update_all(place: "こもれび公園")
  ActiveRecord::Base.lease_connection.execute("ALTER TABLE reservations AUTO_INCREMENT = 5001")
RUBY
FileUtils.mkdir_p("/srv/events")
system(ENV["LAB_NGINX"], exception: true)
data = {ruby: RUBY_VERSION, puma: Gem.loaded_specs["puma"]&.version.to_s, nginx: "1.30.6"}

begin
  # ログレベルごとに、1件のリクエストで増えるログの量を調べる。
  data[:levels] = %w[info debug].to_h do |level|
    reset(level)
    member = level == "info" ? 2 : 3
    mine = book(member)["location"][%r{/reservations/\d+}]
    ["/events/12", mine].each { |path| get(path, cookie: login(member)) }
    bytes = {"/events/12" => "/events/12", "/reservations/:id" => mine}.to_h do |name, path|
      before = lines(LOG)
      code = get(path, cookie: login(member))
      abort "#{path} #{code}" unless code == 200
      wait("ログ") { File.readlines(LOG).last.include?("Completed") }
      added = File.readlines(LOG).drop(before).map { |line| plain(line) }
      @sample = added.map { |line| line.chomp.gsub(/\e\[\d+m/, "").sub(/\A\[\h{8}[^\]]+\] ?/, "") }
      [name, added.sum(&:bytesize)]
    end
    stop
    [level, {bytes:, sample: @sample}]
  end

  # 容量が不足する前と後に、同じ操作をする。
  reset
  ask = lambda do |member|
    made = book(member)
    mine = made["location"].to_s[%r{/reservations/\d+}]
    {"GET /up" => get("/up"), "GET /events/12" => get("/events/12"), "POST /events/12/reservations" => made.code.to_i,
     "GET /reservations/:id" => get(mine, cookie: login(member))}
  end
  FileUtils.rm_rf("#{SHARED}/tmp/maps")
  before = ask.(4)
  FileUtils.rm_rf(Dir["#{SHARED}/tmp/maps/*"])
  fill
  File.write(JOURNAL, "")
  marks = [LOG, "#{WORK}/logs/access.log"].map { |path| lines(path) }
  after = ask.(5)
  row = DB.query("SELECT id, status FROM reservations WHERE account_id = 5").first
  data[:full] = {before:, after:, used: used, row:,
                 written: {rails: lines(LOG) - marks[0], nginx: lines("#{WORK}/logs/access.log") - marks[1]},
                 journal: File.readlines(JOURNAL, chomp: true).tally}
  stop

  # 容量が不足した状態から始めて、対応方法を比べる。
  data[:actions] = {
    "restart" => -> { stop; start },
    "rm" => -> { File.delete(LOG) },
    "truncate" => -> { File.truncate(LOG, 0) },
    "copy" => -> { sh("cp #{LOG} #{WORK}/keep/ && cmp #{LOG} #{WORK}/keep/production.log && truncate -s 0 #{LOG}") }
  }.to_h do |name, action|
    reset
    member = 6 + data[:levels].size + %w[restart rm truncate copy].index(name)
    mine = book(member)["location"][%r{/reservations/\d+}]
    File.write(LOG, "[r71] Completed 200 OK in 12ms\n", mode: "a")
    fill
    full = size(LOG)
    FileUtils.rm_rf("#{WORK}/keep"); FileUtils.mkdir_p("#{WORK}/keep")
    see = -> { {used: used, up: get("/up"), page: get(mine, cookie: login(member))} }
    first = see.()
    said = action.call
    second = see.()
    files = sh("lsof -nP +L1 2>/dev/null").lines.drop(1).map(&:split).select { |f| f.last == "(deleted)" && f[9] == LOG }
    kept = [LOG, *Dir["#{WORK}/keep/*"]].map { |path| size(path) }.compact.max
    third = name == "rm" ? (stop; start; see.()) : nil
    stop
    [name, {first:, second:, third:, open_deleted: files.map { |f| f[9..].join(" ") }.uniq, kept: kept == full}.compact]
  end

  # 保存してから空にするスクリプトを、5つの状況で実行する。片方には停止条件がない。
  small = "#{WORK}/small"
  FileUtils.mkdir_p(small)
  system("mount", "-t", "tmpfs", "-o", "size=4m", "tmpfs", small, exception: true)
  data[:scripts] = {
    "full" => ["#{WORK}/keep", -> { fill }],
    "low" => ["#{WORK}/keep", -> { File.write(LOG, "x" * 1_600_000) }],
    "same" => ["/srv/backup", -> { fill }],
    "small" => [small, -> { fill }],
    "other" => ["#{WORK}/keep", -> { File.write(LOG, "x" * 1_600_000); fill("#{SHARED}/tmp/export.csv") }]
  }.to_h do |name, (keep, prepare)|
    [name, %w[clear_log save_log].to_h do |script|
      FileUtils.rm_rf(["/srv/events", "/srv/backup", "#{WORK}/keep", *Dir["#{small}/*"]])
      FileUtils.mkdir_p(["#{SHARED}/log", "#{SHARED}/tmp", keep])
      prepare.call
      before, full = used, Digest::SHA256.file(LOG)
      out, status = Open3.capture2e("full_disk/#{script}.sh", keep)
      copies = [LOG, *Dir["#{keep}/*"]].select { |path| Digest::SHA256.file(path) == full }
      [script, {before:, after: used, exit: status.exitstatus, kept: copies.any?, cleared: size(LOG).zero?,
                said: out.gsub(WORK, "/mnt").gsub("/mnt/keep", "/mnt/logs").gsub("/mnt/small", "/mnt/logs").strip}]
    end]
  end

  File.write("full_disk/records.json", JSON.pretty_generate(data) + "\n")
ensure
  Process.kill(:TERM, map)
end
