# frozen_string_literal: true

require "open3"
require_relative "../notices/setup"
require_relative "../notices/worker"
require_relative "job"

SMTP = SmtpServer.new
WORKER = File.join(__dir__, "worker.rb")
ActionMailer::Base.smtp_settings = {address: "127.0.0.1", port: SMTP.port, open_timeout: 2, read_timeout: 10}
PATHS = {"now" => "/events/7/reservations", "later" => "/later/7"}.freeze

data = {ruby: RUBY_VERSION, rails: Rails.version, sidekiq: Sidekiq::VERSION, redis: Sidekiq.redis { |r| r.info["redis_version"] },
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"), answers: [], counts: [], changes: [], specs: []}

RSpec.describe "メール送信をバックグラウンドジョブにする", order: :defined do
  before do
    prepare_booking
    Sidekiq.redis(&:flushall)
    SMTP.reset
  end

  def apply(path, id = 1, name = "伊藤")
    session = ActionDispatch::Integration::Session.new(MemberApp)
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    session.post(path, params: {account_id: id, name:})
    [session.response.status, (Process.clock_gettime(Process::CLOCK_MONOTONIC) - started).floor]
  end

  def queued = Sidekiq::Queue.new("mailers").size
  def retries = Sidekiq::RetrySet.new.map { |j| {error: j["error_class"], count: j["retry_count"]} }

  it "申し込みのレスポンスが返るまでの時間を比べる" do
    server, worker = SmtpServer.new, nil
    ActionMailer::Base.smtp_settings = ActionMailer::Base.smtp_settings.merge(port: server.port)
    worker = Worker.new(WORKER, smtp_port: server.port)
    %w[fast slow closed].each do |smtp|
      server.delay = smtp == "slow" ? 3 : 0
      server.close if smtp == "closed"
      %w[now later].each do |where|
        prepare_booking
        server.reset
        status, seconds = apply(PATHS[where])
        at_response = server.inbox.size
        done = -> { smtp == "closed" ? where == "now" || retries.any? : server.inbox.any? }
        Worker.wait_until("メールの結果", &done)
        data[:answers] << {where:, smtp:, status:, seconds:, reservations: Reservation.count,
                           at_response: smtp == "slow" ? at_response : nil, received: server.inbox.size, retries: retries}
      end
    end
    expect(data[:answers].map { |a| a.values_at(:where, :smtp, :status, :seconds, :received) }).to eq(
      [["now", "fast", 303, 0, 1], ["later", "fast", 303, 0, 1], ["now", "slow", 303, 3, 1], ["later", "slow", 303, 0, 1],
       ["now", "closed", 500, 0, 0], ["later", "closed", 303, 0, 0]]
    )
  ensure
    worker&.stop
    ActionMailer::Base.smtp_settings = ActionMailer::Base.smtp_settings.merge(port: SMTP.port)
  end

  it "ワーカーを停止したまま申し込み、後で起動する" do
    look = -> { {reservations: Reservation.count, queued:, received: SMTP.inbox.size} }
    data[:counts] << {step: "stopped", **look.call}
    [[1, "伊藤"], [2, "青木 葵"], [3, "森"]].each do |id, name|
      apply(PATHS["later"], id, name)
      data[:counts] << {step: name, **look.call}
    end
    raw, = Open3.capture2("docker", "exec", ENV.fetch("REDIS_CONTAINER"), "redis-cli", "--raw", "LINDEX", "queue:mailers", "-1")
    job = JSON.parse(raw)
    data[:payload] = {"queue" => job["queue"], "wrapped" => job["wrapped"], "retry" => job["retry"],
                      "args" => [job["args"][0].slice("job_class", "queue_name", "arguments", "executions")]}
    data[:length] = Open3.capture2("docker", "exec", ENV.fetch("REDIS_CONTAINER"), "redis-cli", "--no-raw", "LLEN", "queue:mailers").first.strip
    other = Worker.new(WORKER, smtp_port: SMTP.port, queues: %w[default])
    sleep 3
    other.stop
    data[:counts] << {step: "default", **look.call}
    worker = Worker.new(WORKER, smtp_port: SMTP.port)
    worker.drain
    data[:counts] << {step: "started", **look.call}
    expect(data[:counts].map { |c| c.values_at(:reservations, :queued, :received) }).to eq([[0, 0, 0], [1, 1, 0], [2, 2, 0], [3, 3, 0], [3, 3, 0], [3, 0, 3]])
    data[:log] = worker.log.lines.select { |l| l.match?(/: (start|done)/) }.group_by { |l| l[/jid=\w+/] }.values.first
                           .map { |l| l.gsub(/\d{4}-\d\d-\d\dT[\d:.]+Z?/, "2027-05-25T12:04:05.000Z").gsub(/pid=\d+/, "pid=5120").gsub(/tid=\w+/, "tid=a1b2").gsub(/jid=\w+/, "jid=8f3c1e").gsub(/elapsed=[\d.]+/, "elapsed=0.052").strip }
  end

  KINDS = {
    "copied" => ->(r) { CopiedJob.perform_later(r.account.email, r.name, r.id) },
    "unchecked" => ->(r) { UncheckedJob.perform_later(r.id) },
    "checked" => ->(r) { ConfirmationJob.perform_later(r.id) },
    "object" => ->(r) { ObjectJob.perform_later(r) }
  }.freeze
  CHANGES = {
    "none" => ->(_) {},
    "renamed" => ->(r) { r.update!(name: "伊藤 光") },
    "cancelled" => ->(r) { r.update!(status: "cancelled") },
    "deleted" => ->(r) { BookingChange.where(reservation_id: r.id).delete_all; r.delete }
  }.freeze

  it "エンキューしてから実行するまでの間に、予約を変更する" do
    Event.find(7).update!(capacity: 100)
    cases = KINDS.keys.product(CHANGES.keys).map.with_index(11) do |(kind, change), id|
      account = Account.create!(id:, email: "#{kind}-#{change}@example.test", password_digest: PASSWORD_DIGEST)
      ticket = BookingIntake.call(event: Event.find(7), account:, name: "伊藤", source: "web")
      KINDS[kind].call(ticket)
      payload = JSON.parse(Sidekiq.redis { |r| r.lindex("queue:mailers", 0) })["args"][0]["arguments"]
      CHANGES[change].call(ticket)
      {kind:, change:, payload:, email: account.email}
    end
    Worker.new(WORKER, smtp_port: SMTP.port).drain
    failed = Sidekiq::RetrySet.new.to_h { |j| [j["args"][0]["arguments"], j["error_class"]] }
    cases.each do |c|
      mails = SMTP.inbox.select { |m| m.to == [c[:email]] }.map { |m| (Mail.new(m.data).then { |x| x.text_part || x }).decoded.lines.first.strip }
      data[:changes] << {**c.except(:email, :payload), mails:, error: failed[c[:payload]]}
      data[:arguments] ||= {}
      data[:arguments][c[:kind]] ||= c[:payload].map { |v| v.is_a?(Hash) ? v.transform_values { |s| s.sub(%r{/\d+\z}, "/1") } : v == c[:email] ? "ito@example.test" : v.is_a?(Integer) ? 1 : v }
    end
    seen = data[:changes].to_h { |c| [[c[:kind], c[:change]], [c[:mails], c[:error]]] }
    expect(seen[%w[copied renamed]]).to eq([["伊藤 様"], nil])
    expect(seen[%w[copied deleted]]).to eq([["伊藤 様"], nil])
    expect(seen[%w[unchecked renamed]]).to eq([["伊藤 光 様"], nil])
    expect(seen[%w[unchecked cancelled]]).to eq([["伊藤 様"], nil])
    expect(seen[%w[checked cancelled]]).to eq([[], nil])
    expect(seen[%w[checked deleted]]).to eq([[], "ActiveRecord::RecordNotFound"])
    expect(seen[%w[object deleted]]).to eq([[], "ActiveJob::DeserializationError"])
  end

  it "Active Recordのモデルではないオブジェクトは、ジョブに渡せない" do
    plain = Struct.new(:id, :name).new(1, "伊藤")
    expect { ObjectJob.perform_later(plain) }.to raise_error(ActiveJob::SerializationError) { |e| data[:serialization] = e.message.sub(/#<struct.*?>/, "") }
  end

  # 同じ名前のクラスと区別するため、Native の中に読み込む。記録では Native:: を省く。
  def self.native = Module.new { module_eval(File.read(File.join(__dir__, "sidekiq_class.rb"))) }
  Native = native

  it "Sidekiqのクラスで書いたジョブに、いろいろな値を渡す" do
    ticket = BookingIntake.call(event: Event.find(7), account: Account.find(1), name: "伊藤", source: "web")
    push = lambda do |*args|
      Sidekiq.redis(&:flushall)
      Native::ConfirmationJob.perform_async(*args)
      JSON.parse(Sidekiq.redis { |r| r.lindex("queue:mailers", 0) })
    end
    refused = ->(value) { push.call(value) && nil rescue "#{$!.class}: #{$!.message.lines.first.strip}".sub("Native::", "").gsub(/#<Reservation.*?>/m, "#<Reservation id: 1, ...>") }
    values = {"number" => ticket.id, "object" => ticket, "symbol" => :web, "date" => Date.new(2027, 8, 21), "symbol_key" => {source: "web"}, "string_key" => {"source" => "web"}}
    job = push.call(ticket.id)
    Native::ConfirmationJob.new.perform(*job["args"])
    data[:native] = {job: {"class" => job["class"].delete_prefix("Native::"), "queue" => job["queue"], "retry" => job["retry"], "args" => job["args"]},
                     received: SMTP.inbox.size, refused: values.transform_values(&refused)}
    # Sidekiq 6までと同じように、確認しない設定にした場合。
    Sidekiq.strict_args!(false)
    data[:native][:loose] = values.except("number").transform_values { |value| push.call(value)["args"][0].then { _1.is_a?(String) ? _1.sub(/0x\h+/, "0x0000") : _1 } }
    # Active Jobは、同じ値を変換して保存し、実行するときに元に戻す。
    data[:native][:active_job] = values.transform_values { |value| ActiveJob::Arguments.deserialize(ActiveJob::Arguments.serialize([value])) == [value] }
    # トランザクションの中でエンキューし、ロールバックする。
    rolled_back = lambda do |job_class|
      Sidekiq.redis(&:flushall)
      Reservation.transaction { job_class.perform_async(ticket.id); raise ActiveRecord::Rollback }
      queued
    end
    data[:native][:rollback] = {default: rolled_back.call(Native::ConfirmationJob)}
    Sidekiq.transactional_push!
    after = self.class.const_set(:NativeAfter, self.class.native)::ConfirmationJob
    data[:native][:rollback][:transactional_push] = rolled_back.call(after)
    Reservation.transaction { after.perform_async(ticket.id); data[:native][:rollback][:inside] = queued }
    data[:native][:rollback][:committed] = queued
    expect(data[:native][:rollback]).to eq(default: 1, transactional_push: 0, inside: 0, committed: 1)
    expect(data[:native][:refused].transform_values { _1 && _1[/\A\w+/] }).to eq("number" => nil, "object" => "ArgumentError", "symbol" => "ArgumentError", "date" => "ArgumentError", "symbol_key" => "ArgumentError", "string_key" => nil)
    expect(data[:native][:active_job].values).to all(be(true))
    expect(data[:native]).to include(received: 1)
  ensure
    Sidekiq.strict_args!
    Sidekiq.default_job_options.delete("client_class")
  end

  it "バグのあるコードで、どのテストが失敗するかを調べる" do
    [nil, "forgotten", "named", "unchecked", "refused"].each do |broken|
      out, = Open3.capture2({"BROKEN" => broken}, "bundle", "exec", "rspec", File.join(__dir__, "job_spec.rb"), "--format", "json")
      result = JSON.parse(out[/^\{.*\}$/m])
      data[:specs] << {broken: broken || "none", results: result["examples"].map { |e| [e["description"], e["status"]] }}
    end
    failed = data[:specs].to_h { |s| [s[:broken], s[:results].map.with_index(1) { |(_, status), i| i if status == "failed" }.compact] }
    expect(failed).to eq("none" => [], "forgotten" => [1, 2], "named" => [1, 2, 3], "unchecked" => [3], "refused" => [4])
  end

  after(:all) do
    text = JSON.pretty_generate(data) + "\n"
    raise "実行記録にホスト名が残っています" if text.include?(Socket.gethostname)
    File.write(File.join(__dir__, "records.json"), text)
  end
end
