# frozen_string_literal: true

# 第66章の「MySQLとの接続エラー」。bash record.sh connection_errors で実行する（4分ほどかかる）。
# 接続できない場合と、途中で切れた場合に、Railsのログに出る文と、失敗するまでの秒数を記録する。
require "bundler/setup"
require "active_record"
require "action_dispatch"
require "mysql2"
require "json"
require "logger"
require "socket"
require "stringio"

PORT = ENV.fetch("LAB_PORT").to_i
CLOSED = TCPServer.open("127.0.0.1", 0) { |server| server.addr[1] } # 待ち受けているプログラムがないポート
NO_ANSWER = "10.255.255.1" # 返事が届かないアドレス
BASE = {adapter: "mysql2", host: "127.0.0.1", port: PORT, username: "recorder", password: ENV.fetch("LAB_PASSWORD"), database: "rails_lab_recording"}.freeze

class Event < ActiveRecord::Base; end
class Silent < ActiveRecord::Base
  self.abstract_class = true
end
RESULT = {}
def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)

# 例外をRailsのミドルウェアに渡し、スタックトレースより前にログに出る行を取り出す。毎回変わるポート番号は3306に書き換える。
def log_lines(error)
  out = StringIO.new
  logger = Logger.new(out, formatter: ->(*, text) { "#{text}\n" })
  env = Rack::MockRequest.env_for("/events", "action_dispatch.show_exceptions" => :all, "action_dispatch.logger" => logger)
  begin
    ActionDispatch::DebugExceptions.new(->(_) { raise error }).call(env)
  rescue ActiveRecord::ActiveRecordError
    nil
  end
  out.string.gsub(/:(#{PORT}|#{CLOSED})\b/o, ":3306").lines.map(&:strip).reject(&:empty?).take_while { |line| !line.start_with?("Information for") }
end

def attempt(name)
  started = clock
  RESULT[name] = {ok: yield}
rescue ActiveRecord::ActiveRecordError => e
  RESULT[name] = {seconds: (clock - started).round(1), log: log_lines(e)}
end
def connect(**) = ActiveRecord::Base.establish_connection(**BASE, **)
def sql(text) = ActiveRecord::Base.lease_connection.execute(text)
def id = ActiveRecord::Base.lease_connection.select_value("SELECT CONNECTION_ID()")

# connect_timeout を指定しない場合は時間がかかるので、ほかの記録と同時に進める。
waiting = Thread.new do
  Silent.establish_connection(**BASE, host: NO_ANSWER)
  attempt(:no_answer) { Silent.lease_connection.select_value("SELECT 1") }
end

connect
sql("CREATE TABLE events (id BIGINT PRIMARY KEY AUTO_INCREMENT, title VARCHAR(20))")
Event.create!(title: "夜の天体観測会")
admin = Mysql2::Client.new(**BASE.slice(:host, :port, :password), username: "root")
cut = -> { admin.query("KILL #{id}"); sleep 0.2 }
idle = -> { sql("SET SESSION wait_timeout = 1"); sleep 2 }

# トランザクションの外で切れた後に、成功する処理と例外になる処理を比べる。
RESULT[:cut_outside] = {
  "Event.count" => -> { Event.count },
  "Event.create!(title: '植物園の見学会')" => -> { Event.create!(title: "植物園の見学会") },
  "Event.update_all(title: '夜の天体観測会')" => -> { Event.update_all(title: "夜の天体観測会") },
  "Event.find_by_sql('SELECT * FROM events')" => -> { Event.find_by_sql("SELECT * FROM events") }
}.map do |code, operation|
  before = id
  cut.()
  operation.call
  {code:, before:, after: id}
rescue ActiveRecord::ConnectionFailed => e
  {code:, failed: e.class.name}
end
attempt(:cut_inside) { Event.transaction { cut.(); Event.count } }
# プールに返却してから切れた場合は、次に使うときに接続を確認する。
attempt(:idle_outside) { before = id; sql("SET SESSION wait_timeout = 1"); ActiveRecord::Base.connection_handler.clear_active_connections!; sleep 3; {before:, updated: Event.update_all(title: "夜の天体観測会"), after: id} }
attempt(:idle_inside) { Event.transaction { idle.(); Event.count } }
attempt(:cut_running) { mine = id; Thread.new { sleep 0.5; admin.query("KILL #{mine}") }; ActiveRecord::Base.lease_connection.select_value("SELECT SLEEP(3)") }
connect(port: CLOSED); attempt(:refused) { Event.count }
connect(host: NO_ANSWER, connect_timeout: 5); attempt(:no_answer_5) { Event.count }
connect(host: "db01.invalid"); attempt(:unknown_host) { Event.count }
connect(password: "x"); attempt(:password) { Event.count }

waiting.join
RESULT[:wait_timeout] = admin.query("SELECT @@GLOBAL.wait_timeout AS value").first["value"]
RESULT[:rails] = ActiveRecord.version.to_s
File.write("#{__dir__}/records.json", JSON.pretty_generate(RESULT) + "\n")
