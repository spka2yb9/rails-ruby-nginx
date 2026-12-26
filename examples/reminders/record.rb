# frozen_string_literal: true

# 第59章。2つのプロセスでの同時実行、途中での強制終了と再実行、実行されなかったことの検知を記録する。
require_relative "boot"
require_relative "server"
require_relative "../notices/smtp_server"
require "rake"

# 架空のメール配信サービス。Idempotency-Key が同じリクエストは1回として扱う。
class DeliveryServer
  attr_reader :port, :sent

  def initialize
    @server = TCPServer.new("127.0.0.1", 0)
    @port, @sent, @lock = @server.addr[1], {}, Mutex.new
    Thread.new { loop { Thread.new(@server.accept) { |s| serve(s) } } }
  end

  def reset = @sent.clear

  private

  def serve(socket)
    head = socket.gets("\r\n\r\n")
    mail = JSON.parse(socket.read(head[/^content-length: (\d+)/i, 1].to_i))
    key = head[/^idempotency-key: (\S+)/i, 1]
    id = @lock.synchronize { @sent[key] ||= mail; @sent.keys.index(key) + 1 }
    body = JSON.generate(id: "msg_#{id}")
    socket.write("HTTP/1.1 201 Created\r\nContent-Type: application/json\r\nContent-Length: #{body.bytesize}\r\nConnection: close\r\n\r\n#{body}")
  ensure
    socket.close
  end
end

SMTP, DELIVERY = SmtpServer.new, DeliveryServer.new
DeliveryService.port = DELIVERY.port
ActionMailer::Base.delivery_method = :smtp
ActionMailer::Base.smtp_settings = {address: "127.0.0.1", port: SMTP.port, enable_starttls_auto: false}
WAYS = {"direct" => "ways/direct.rake", "guarded" => "ways/guarded.rake", "saved" => "app/lib/tasks/reminders.rake"}.freeze
EVENING, MORNING = JST.local(2027, 8, 20, 19), JST.local(2027, 8, 21, 8)

# 別のプロセスで処理を実行し、出力と終了の仕方を返すThreadを返す。
def child(now)
  reader, writer = IO.pipe
  pid = fork do
    reader.close
    $stdout.reopen(writer).sync = true
    $stderr.reopen(writer)
    travel_to(now) { yield }
    exit!(0)
  rescue Exception => e # rubocop:disable Lint/RescueException
    warn "#{e.class}: #{e.message}"
    exit!(1)
  end
  writer.close
  Thread.new do
    out = reader.read
    status = Process.wait2(pid).last
    {output: out.strip, ended: status.signaled? ? "SIG#{Signal.signame(status.termsig)}" : status.exitstatus}
  end
end

def prepare(way, now, *args, &hook)
  child(now) do
    Rake.application = Rake::Application.new
    Rake::Task.define_task(:environment)
    load File.join(__dir__, WAYS.fetch(way))
    hook&.call
    Rake::Task["reminders:prepare"].invoke(*args)
  end
end

def dispatch(now) = child(now) { DispatchMessagesJob.perform_now }

def mails
  to = SMTP.inbox.flat_map(&:to) + DELIVERY.sent.values.map { _1["to"] }
  PEOPLE.transform_values { |account| to.count("#{account}@example.test") }
end

def empty
  reset
  SMTP.reset
  DELIVERY.reset
end

# 対象の予約を取り出した後、全部のプロセスがそろうまで待つ。
def together(count)
  arrived, arrive = IO.pipe
  go, start = IO.pipe
  hook = lambda do
    EventReminder.singleton_class.prepend(Module.new do
      define_method(:targets) { |date| super(date).load.tap { arrive.write("."); go.read(1) } }
    end)
  end
  runs = yield(hook)
  arrived.read(count)
  start.write("." * count)
  runs.map(&:value)
ensure
  [arrived, arrive, go, start].each(&:close)
end

data = {ruby: RUBY_VERSION, rails: Rails.version, mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()")}

# 1節。app01だけで実行した場合と、app01とapp02で同時に実行した場合。
data[:servers] = %w[direct saved].product([1, 2]).map do |way, count|
  empty
  runs = together(count) { |hook| Array.new(count) { prepare(way, EVENING, &hook) } }
  rows = OutboundMessage.count
  Array.new(count) { dispatch(EVENING + 1.minute) }.each(&:value)
  {way:, count:, outputs: runs.map { _1[:output] }, ended: runs.map { _1[:ended] }, rows:, mails: mails}
end
check("同時実行", data[:servers].map { [_1[:way], _1[:count], _1[:rows], _1[:mails].values] },
      [["direct", 1, 0, [1, 1, 1, 0]], ["direct", 2, 0, [2, 2, 2, 0]], ["saved", 1, 3, [1, 1, 1, 0]], ["saved", 2, 3, [1, 1, 1, 0]]])

# 2節。19時の実行を途中で強制終了し、3通りの方法で再実行する。
CUT = {
  "direct" => -> { count = 0; ActionMailer::Base.register_observer(Class.new { define_singleton_method(:delivered_email) { |_| Process.kill(:KILL, $$) if (count += 1) == 2 } }) },
  "saved" => -> { OutboundMessage.define_singleton_method(:insert_all) { |*| Process.kill(:KILL, $$) } }
}.freeze
RERUNS = {"evening" => [EVENING + 10.minutes], "morning" => [MORNING], "dated" => [MORNING, "2027-08-21"]}.freeze
data[:reruns] = WAYS.keys.product(RERUNS.keys).map do |way, rerun|
  empty
  first = prepare(way, EVENING, &CUT.fetch(way, CUT["direct"])).value
  dispatch(EVENING + 1.minute).value
  before = mails
  now, *args = RERUNS.fetch(rerun)
  second = prepare(way, now, *args).value
  dispatch(now + 1.minute).value
  {way:, rerun:, first:, before:, second:, after: mails}
end
check("再実行", data[:reruns].map { [_1[:way], _1[:rerun], _1[:before].values, _1[:after].values] }, [
  ["direct", "evening", [1, 1, 0, 0], [2, 2, 1, 0]], ["direct", "morning", [1, 1, 0, 0], [1, 1, 0, 1]], ["direct", "dated", [1, 1, 0, 0], [2, 2, 1, 0]],
  ["guarded", "evening", [1, 1, 0, 0], [1, 1, 0, 0]], ["guarded", "morning", [1, 1, 0, 0], [1, 1, 0, 1]], ["guarded", "dated", [1, 1, 0, 0], [1, 1, 0, 0]],
  ["saved", "evening", [0, 0, 0, 0], [1, 1, 1, 0]], ["saved", "morning", [0, 0, 0, 0], [0, 0, 0, 1]], ["saved", "dated", [0, 0, 0, 0], [1, 1, 1, 0]]
])

# 保存した直後に強制終了した場合、保存した後にキャンセルした場合、イベントの開始後に再実行した場合。
after_save = -> { TaskRun.define_singleton_method(:create!) { |*| Process.kill(:KILL, $$) } }
data[:others] = {
  after_save: lambda {
    prepare("saved", EVENING, &after_save).value
    dispatch(EVENING + 1.minute).value
    prepare("saved", EVENING + 10.minutes).value
    dispatch(EVENING + 11.minutes).value
  },
  cancelled: lambda {
    prepare("saved", EVENING).value
    Reservation.find(2).update!(status: "cancelled")
    dispatch(EVENING + 1.minute).value
  },
  started: lambda {
    prepare("saved", JST.local(2027, 8, 21, 19, 30), "2027-08-21").value
    dispatch(JST.local(2027, 8, 21, 19, 31)).value
  },
  stopped: lambda {
    MailStop.create!(email: "aoki@example.test", reason: "bounced")
    prepare("saved", EVENING).value
    dispatch(EVENING + 1.minute).value
  }
}.transform_values { |scene| empty; scene.call; {rows: OutboundMessage.count, mails: mails} }
check("ほかの場合", data[:others].transform_values { [_1[:rows], _1[:mails].values] },
      {after_save: [3, [1, 1, 1, 0]], cancelled: [3, [1, 0, 1, 0]], started: [3, [0, 0, 0, 0]], stopped: [3, [1, 0, 1, 0]]})

# before_deliver の確認は、deliver_now では実行され、配信サービスのAPIへ送るときは実行されない。
empty
MailStop.create!(email: "aoki@example.test", reason: "bounced")
aoki = OutboundMessage.create!(reservation_id: 2, kind: "reminder")
ReservationMailer.reminder(aoki.reservation).deliver_now
data[:bypass] = {deliver_now: SMTP.inbox.size}
DeliveryService.post(aoki, key: aoki.key)
data[:bypass][:delivery_service] = DELIVERY.sent.size
check("送信を止めた宛先", data[:bypass], {deliver_now: 0, delivery_service: 1})

# insert_all が発行するSQLと、DBサーバーのタイムゾーンの影響。
def sql
  seen = []
  watch = ActiveSupport::Notifications.subscribe("sql.active_record") { |event| seen << event.payload[:sql] }
  yield
  seen.grep(/\AINSERT/)
ensure
  ActiveSupport::Notifications.unsubscribe(watch)
end
empty
data[:sql] = sql { travel_to(EVENING) { EventReminder.prepare(Date.new(2027, 8, 21)) } }
first_ids = OutboundMessage.ids
travel_to(EVENING) { EventReminder.prepare(Date.new(2027, 8, 21)) }
check("2回目の行", OutboundMessage.ids, first_ids)
data[:clock] = %w[+00:00 +09:00].to_h do |zone|
  empty
  connection = OutboundMessage.lease_connection
  connection.execute("SET SESSION time_zone = '#{zone}'")
  EventReminder.prepare(Date.new(2027, 8, 21))
  ahead = ((OutboundMessage.first.updated_at - Time.now) / 3600).round
  due = OutboundMessage.first.due?
  connection.execute("SET SESSION time_zone = '+00:00'")
  # 時刻を明示して渡した場合。
  OutboundMessage.delete_all
  now = Time.current
  OutboundMessage.insert_all([{reservation_id: 1, kind: "reminder", created_at: now, updated_at: now}])
  [zone, {hours_ahead: ahead, due: due, due_with_times: OutboundMessage.first.due?}]
end

empty
prepare("saved", EVENING).value
dispatch(EVENING + 1.minute).value
data[:mail] = DELIVERY.sent.values.first

# 同じ処理をジョブとして2回実行した場合。
empty
2.times { child(EVENING) { PrepareRemindersJob.perform_now }.value }
data[:job] = {rows: OutboundMessage.count, runs: TaskRun.pluck(:target_on, :count)}
check("ジョブ", data[:job], {rows: 3, runs: [[Date.new(2027, 8, 21), 3]] * 2})

save(__dir__, data)
puts JSON.pretty_generate(data)
