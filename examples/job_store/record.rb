# frozen_string_literal: true

# 第56章。ジョブを予約と同じMySQLに保存するSolid Queueで、第56章の「プロセスの強制終了」と同じ位置でプロセスを終了する。
require_relative "boot"
require_relative "../notices/setup"
require "tempfile"
load Gem.loaded_specs["solid_queue"].full_gem_path + "/lib/generators/solid_queue/install/templates/db/queue_schema.rb"
load File.join(__dir__, "../outbox/inside.rb") # 予約の保存とエンキューを、1つのトランザクションに入れたコード

SMTP = SmtpServer.new
def check(what, got, want) = got == want || raise("#{what}が予想と違います\n　結果 #{got.inspect}\n　予想 #{want.inspect}")

def wait_until(label, limit: 40)
  (limit * 10).times { return if yield; sleep 0.1 }
  raise "タイムアウト　#{label}"
end

# ワーカーを別のプロセスで起動し、ブロックが終わったら停止を指示する。
def worker(smtp: SMTP.port, **env)
  log = Tempfile.new("solid_queue")
  env = env.transform_keys(&:to_s).merge("SMTP_PORT" => smtp.to_s)
  pid = spawn(env, RbConfig.ruby, File.join(__dir__, "worker.rb"), out: log.path, err: log.path)
  yield
rescue StandardError
  warn File.read(log.path)
  raise
ensure
  Process.kill(:TERM, pid)
  Process.wait(pid)
end

def apply(account) = BookingIntake.call(event: Event.find(7), account:, name: "伊藤", source: "web")

# 子プロセスで申し込みを受け付け、COMMITの直前か直後に強制終了する。
class Killer
  def initialize(at) = @at = at
  def start(*, payload) = (die if @at == "before_commit" && payload[:sql] == "COMMIT")
  def finish(*, payload) = (die if @at == "after_commit" && payload[:sql] == "COMMIT")
  def die = (Process.kill(:KILL, Process.pid); sleep)
end

def killed_at(stop, account)
  child = fork do
    ActiveSupport::Notifications.subscribed(Killer.new(stop), "sql.active_record") { apply(account) }
    exit!(1)
  end
  Process.wait(child)
  check("強制終了", $?.signaled?, true)
end

FAILED, JOBS = SolidQueue::FailedExecution, SolidQueue::Job
def jobs = {ready: SolidQueue::ReadyExecution.count, claimed: SolidQueue::ClaimedExecution.count, failed: FAILED.count}
def error = FAILED.first&.then { |f| {"class" => f.exception_class, "message" => f.message.sub(/pid=\d+/, "pid=2102")} }
def settled = jobs.values.sum.zero? || jobs == {ready: 0, claimed: 0, failed: 1}
def drain(**env) = worker(**env) { wait_until("すべてのジョブが終わる") { settled } }

prepare = lambda do |stop|
  prepare_booking(capacity: 100)
  JOBS.delete_all
  [SolidQueue::ReadyExecution, SolidQueue::ClaimedExecution, FAILED].each(&:delete_all)
  SMTP.reset
  SMTP.hold = 0
  Account.create!(email: "#{stop}@example.test", password_digest: PASSWORD_DIGEST)
end

# 1件の申し込みからメールの送信までに実行した、ジョブに関するSQL。
prepare.call("plain")
sqls = []
ActiveSupport::Notifications.subscribed(->(*, payload) { sqls << payload[:sql] }, "sql.active_record") { apply(Account.first) }
saved = JOBS.last
row = {queue_name: saved.queue_name, class_name: saved.class_name, arguments: saved.arguments["arguments"], finished_at: saved.finished_at}
performed = Tempfile.create("sql") do |file|
  drain(SQL_LOG: file.path)
  File.readlines(file.path, chomp: true)
end
check("送信したメール", SMTP.inbox.size, 1)
short = ->(sql) { sql.delete("`").sub(/\(.*/, "…").sub(/ FORCE INDEX \S+/, "").strip }
writes = ->(list) { list.grep(/\A(INSERT INTO|UPDATE|DELETE FROM) `solid_queue_(?!processes)/).map { |sql| sql.delete("`")[/\A(INSERT INTO|UPDATE|DELETE FROM) \w+/] } }
fetch = performed.grep(/FROM `solid_queue_ready_executions`.*SKIP LOCKED/).first.delete("`").gsub("solid_queue_ready_executions.", "")
enqueued = sqls.grep(/\A(BEGIN|COMMIT|INSERT INTO `(reservations|solid_queue_\w+)`)/).map(&short)

# プロセスを終了する。
stops = %w[before_commit after_commit fetched replied].map do |stop|
  account = prepare.call(stop)
  left = nil
  case stop
  when "before_commit", "after_commit"
    killed_at(stop, account)
    left = jobs
    drain
  when "fetched"
    apply(account)
    worker(STOP: "1") { wait_until("ワーカーの強制終了") { jobs[:failed] == 1 } }
    left = jobs
    drain
  when "replied"
    SMTP.hold = 8 # 終了を待つ時間の上限（5秒）より長く、レスポンスを返さない
    apply(account)
    worker { wait_until("1通目") { SMTP.inbox.size == 1 } }
    left = jobs
    SMTP.hold = 0
    drain
  end
  {stop:, reservations: Reservation.where(account:).count, left:, finished: jobs, error: error, mails: SMTP.inbox.size}
end
check("終了した位置ごとの結果", stops.map { |s| [s[:stop], s[:reservations], s[:left].values, s[:finished].values, s[:mails]] },
      [["before_commit", 0, [0, 0, 0], [0, 0, 0], 0], ["after_commit", 1, [1, 0, 0], [0, 0, 0], 1],
       ["fetched", 1, [0, 0, 1], [0, 0, 1], 0], ["replied", 1, [1, 0, 0], [0, 0, 0], 2]])

# 失敗したジョブを、担当者が再実行する。
prepare.call("retry")
apply(Account.first)
worker(STOP: "1") { wait_until("ワーカーの強制終了") { jobs[:failed] == 1 } }
FAILED.first.retry
drain
retried = {mails: SMTP.inbox.size, jobs:}
check("再実行", retried, {mails: 1, jobs: {ready: 0, claimed: 0, failed: 0}})

# SMTPサーバーに接続できない場合。Solid Queueには自動でリトライする機能がない。
prepare.call("refused")
apply(Account.first)
closed = TCPServer.new("127.0.0.1", 0).then { |s| s.addr[1].tap { s.close } }
worker(smtp: closed) { wait_until("ジョブの失敗") { jobs[:failed] == 1 }; sleep 3 }
refused = {jobs:, scheduled: SolidQueue::ScheduledExecution.count, error: error["class"]}
check("接続できない場合", refused, {jobs: {ready: 0, claimed: 0, failed: 1}, scheduled: 0, error: "Errno::ECONNREFUSED"})

data = {ruby: RUBY_VERSION, rails: Rails.version, solid_queue: SolidQueue::VERSION,
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        shutdown_timeout: SolidQueue.shutdown_timeout.to_i, alive_threshold: SolidQueue.process_alive_threshold.to_i,
        enqueued:, row:, fetch:, writes: {enqueue: writes.call(sqls), perform: writes.call(performed)}, stops:, retried:, refused:}
text = JSON.pretty_generate(data) + "\n"
puts text
raise "実行記録にホスト名かパスが残っています" if text.include?(Socket.gethostname) || text.match?(%r{/home/|/tmp/})
File.write(File.join(__dir__, "records.json"), text)
