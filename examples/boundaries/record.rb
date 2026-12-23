# frozen_string_literal: true

require_relative "setup"
require_relative "../intake/trial"
require_relative "trace"
require_relative "apart"

HERE = __dir__
data = {**VERSIONS, changes: [], fence: {}, links: []}
patch = ->(name) { File.join(HERE, "changes", "#{name}.diff") }

# 3つの構成に同じ仕様変更を加え、変更したファイルとテストの結果を記録する。
CHANGES = [
  ["scattered", "none", []], ["module", "none", []], ["service", "none", []],
  ["scattered", "amount", %w[amount-scattered]], ["scattered", "missed", %w[missed]], ["module", "amount", %w[amount-module]],
  ["service", "amount", %w[amount-service-events amount-service-billing]],
  ["service", "events", %w[amount-service-events]], ["service", "billing", %w[amount-service-billing]],
  ["scattered", "log", %w[log-scattered]], ["module", "log", %w[log-module]], ["service", "log", %w[log-service-billing]]
].freeze
TAGS = {"none" => %w[base], "log" => %w[~half]}.freeze
data[:changes] = CHANGES.map do |design, change, names|
  examples = Trial.run(base: File.join(HERE, "designs", design), spec: File.join(HERE, "spec/refund_spec.rb"), patches: names.map(&patch),
                       tags: TAGS.fetch(change, %w[~log]), lib: "none/*.rb") { |dir| Design.load(dir) }
  Tables.restore
  {design:, change:, files: names.flat_map { |n| Trial.numstat(patch[n]) }, examples:}
end

# モジュールの外から、決済のデータを参照する。
data[:fence][:tries] = apart do
  Tables.reset
  Design.load(File.join(HERE, "designs/module"))
  {
    constant: 'Billing::Payment.where(state: "paid").count',
    association: 'Reservation.has_many(:payments, class_name: "Billing::Payment"); Reservation.find(1).payments.count',
    sql: 'Reservation.joins("JOIN payments ON payments.reservation_id = reservations.id").count'
  }.map do |name, code|
    result = begin
      eval(code).to_s
    rescue NameError, ActiveRecord::ActiveRecordError => e
      "#{e.class}: #{e.message.lines.first.strip}"
    end
    {name:, code:, result:}
  end
end
data[:fence][:spec] = %w[scattered module].to_h do |design|
  [design, Trial.run(base: File.join(HERE, "designs", design), spec: File.join(HERE, "spec/boundaries_spec.rb"), lib: "none/*.rb") { |dir| Dir.chdir(dir) }.first]
end

# 決済サービスを別のプロセスで起動し、ブロックにポート番号を渡す。
def billing_service(log)
  from, to = IO.pipe
  child = fork do
    $VERBOSE = nil
    from.close
    Dir[File.join(HERE, "designs/service/billing/app/{models,controllers}/*.rb")].sort.each { |f| load f }
    trace = Trace.new(log)
    routes = Design.billing_routes
    app = lambda do |env|
      trace.note("billing", "#{env["REQUEST_METHOD"]} #{env["PATH_INFO"]}")
      trace.watch { routes.call(env) }.tap { |status,| trace.note("billing", status.to_s) }
    end
    to.puts WebServer.run(app)
    to.close
    sleep
  end
  to.close
  yield Integer(from.gets)
ensure
  Process.kill(:KILL, child)
  Process.wait(child)
end

def closed_port = TCPServer.open("127.0.0.1", 0) { |s| s.addr[1] }

# 予約と決済の今の状態。one だけは、決済のデータも予約と同じデータベースにある。
def state(link)
  db = link == "one" ? ActiveRecord::Base : BillingDb
  {reservation: Reservation.find(1).status, payment: db.connection.select_value("SELECT state FROM payments WHERE id = 1")}
end

def load_link(link, port)
  ENV["BILLING_URL"] = "http://127.0.0.1:#{port}"
  load File.join(HERE, "designs/service/events/app/models/billing.rb") if %w[http outbox].include?(link)
  load File.join(HERE, "links/#{link}.rb")
end

# 停止する位置。処理が2つに分かれる方法では、1つ目が終わった直後に停止する。
KILLS = {"one" => [1, :start], "two" => [2, :start], "http" => [1, :finish], "outbox" => [1, :finish]}.freeze
data[:links] = KILLS.keys.product(%w[none killed down]).filter_map do |link, trouble|
  next if link == "one" && trouble == "down"

  Tables.reset
  log = Tempfile.new("trace").path
  lines = -> { File.readlines(log).map { |l| JSON.parse(l) } }
  cancel = lambda do |port, kill|
    apart do
      if link == "two" && trouble == "down" && kill != :again
        configs = ActiveRecord::Base.configurations.configs_for(env_name: "test").to_h { |c| [c.name, c.configuration_hash] }
        ActiveRecord::Base.configurations = {"test" => {**configs, "billing" => {**configs["billing"], port: closed_port}}}
      end
      load_link(link, port)
      trace = Trace.new(log, kill: kill.is_a?(Array) ? kill : nil)
      begin
        trace.watch { Reservation.find(1).cancel_and_refund!(actor: Account.find(1)) }
        "ok"
      rescue SystemCallError, ActiveRecord::ActiveRecordError, Reservation::Conflict => e
        trace.note("app", e.class.name)
        e.class.name
      end
    end
  end
  first = {}
  run = ->(port) { first = {result: cancel.(port, trouble == "killed" ? KILLS[link] : nil), beats: lines.call, state: state(link)} }
  trouble == "down" ? run.(closed_port) : billing_service(log, &run)
  # 復旧した後に、未送信の依頼を送るジョブと、返金のジョブを実行する。
  File.truncate(log, 0)
  billing_service(log) do |port|
    refunded = apart do
      load_link(link, port)
      load File.join(HERE, "designs/service/billing/app/models/payment.rb") unless defined?(Payment)
      load File.join(HERE, "designs/scattered/app/jobs/refund_payments_job.rb")
      trace = Trace.new(log)
      trace.watch do
        [("SendRefundRequestsJob" if link == "outbox"), "RefundPaymentsJob"].compact.each do |job|
          trace.note("app", job)
          job.constantize.new.perform
        end
      end
      Minato::LOG
    end
    later = {beats: lines.call, state: state(link), refunded:}
    again = state(link)[:reservation] == "cancelled" ? cancel.(port, :again) : nil
    {link:, trouble:, first:, later:, again:}
  end
end

# データベースを分けると、1つのSQLでは結合できない。最後に実行した記録の状態（予約番号1はキャンセルして返金済み）を使う。
ActiveRecord::Base.connection.drop_table(:payments)
data[:joins] = apart do
  load File.join(HERE, "links/two.rb")
  joined = begin
    Reservation.joins("JOIN payments ON payments.reservation_id = reservations.id").count.to_s
  rescue ActiveRecord::StatementInvalid => e
    e.message.lines.first.strip
  end
  # 同じMySQLサーバーにある間は、データベース名を付ければ結合できる。
  qualified = Reservation.joins("JOIN rails_lab_billing.payments AS p ON p.reservation_id = reservations.id").count
  event = Event.find(7)
  sql = []
  note = lambda do |*, payload|
    next if payload[:name] == "SCHEMA"
    values = payload[:binds].map(&:value_for_database)
    sql << payload[:sql].delete("`").gsub("?") { values.shift.to_s }
  end
  states = ActiveSupport::Notifications.subscribed(note, "sql.active_record") { event.payments.pluck(:state) }
  {joined:, qualified:, sql:, states:}
end

File.write(File.join(HERE, "records.json"), JSON.pretty_generate(data) + "\n")
puts "仕様変更#{data[:changes].size}通り、連携#{data[:links].size}通りを記録しました"
