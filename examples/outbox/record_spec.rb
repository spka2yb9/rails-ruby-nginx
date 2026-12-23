# frozen_string_literal: true

require_relative "../notices/setup"
require_relative "../notices/worker"
require_relative "../confirmation_job/job"
require_relative "outbound_message"
OutboxTable.create

SMTP = SmtpServer.new
WORKER = File.join(__dir__, "worker.rb")
ActionMailer::Base.smtp_settings = {address: "127.0.0.1", port: SMTP.port, open_timeout: 2, read_timeout: 10}
VERSIONS = %w[inside after deferred].freeze

data = {ruby: RUBY_VERSION, rails: Rails.version, sidekiq: Sidekiq::VERSION, redis: Sidekiq.redis { |r| r.info["redis_version"] },
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"),
        default: ActiveJob::Base.enqueue_after_transaction_commit, timings: [], stops: [], outbox: []}

# 発行したSQL、ジョブのエンキュー、メールの送信を実行順に記録する。hooks に指定したタイミングで、渡された処理を実行する。
class Watch
  NAMES = {/\ABEGIN/ => "begin", /\AINSERT INTO `reservations`/ => "reservation", /\AINSERT INTO `outbound_messages`/ => "message",
           /\ACOMMIT/ => "commit", /\AROLLBACK/ => "rollback"}.freeze
  attr_reader :log

  def initialize(**hooks) = (@hooks, @log = hooks, [])

  def around(&)
    ActiveSupport::Notifications.subscribed(self, /\A(sql\.active_record|enqueue\.active_job|deliver\.action_mailer)\z/, &)
  end

  def start(name, _, payload) = @hooks[:"before_#{label(name, payload)}"]&.call

  def finish(name, _, payload)
    found = label(name, payload) or return
    @log << found
    @hooks[:"after_#{found}"]&.call
  end

  private

  def label(name, payload)
    return name[/\A\w+/] unless name.start_with?("sql")
    NAMES.find { |pattern, _| pattern.match?(payload[:sql]) }&.last
  end
end

RSpec.describe "保存後に通知が漏れる原因を調べる", order: :defined do
  before do
    OutboundMessage.delete_all
    prepare_booking(capacity: 100)
    Sidekiq.redis(&:flushall)
    SMTP.reset
    SMTP.delay = SMTP.hold = 0
  end

  def use(name)
    was, $VERBOSE = $VERBOSE, nil
    load File.join(__dir__, "#{name}.rb")
  ensure
    $VERBOSE = was
  end

  def member(key) = Account.create!(email: "#{key}@example.test", password_digest: PASSWORD_DIGEST)
  def mails(account) = SMTP.inbox.count { |m| m.to == [account.email] }
  def apply(account) = BookingIntake.call(event: Event.find(7), account:, name: "伊藤", source: "web")
  def failures = Sidekiq::RetrySet.new.to_h { |j| [j["args"][0]["arguments"][0], j["error_class"]] }
  def jobs = Sidekiq::Queue.new("mailers").to_a.map { |j| j["args"][0]["arguments"][0] }

  # 子プロセスで処理を実行し、指定したタイミングで強制終了する。
  def killed(**hooks)
    child = fork do
      Watch.new(**hooks.transform_values { -> { Process.kill(:KILL, Process.pid); sleep } }).around { yield }
      exit!(0)
    rescue Exception => e # 子プロセスがRSpecの続きを実行しないようにする
      warn e.full_message
      exit!(2)
    end
    Process.wait(child)
    raise "子プロセスが失敗しました" if $?.exitstatus == 2
    $?.signaled?
  end

  it "ジョブをエンキューするタイミングを変える" do
    rows = {}
    VERSIONS.product(%w[late rollback]).each do |version, event|
      use(version)
      account, ids = member("#{version}-#{event}"), nil
      before = jobs
      watch = Watch.new
      watch.around do
        ActiveRecord::Base.transaction(joinable: event == "rollback", requires_new: event == "rollback") do
          ids = apply(account).id
          raise ActiveRecord::Rollback
        end if event == "rollback"
        ids = apply(account).id if event == "late"
      end
      rows[[version, event]] = {account:, id: ids, log: watch.log, queued: (jobs - before).size}
    end
    worker = Worker.new(WORKER, smtp_port: SMTP.port)
    Worker.wait_until("キューが空になる") { jobs.empty? }
    Worker.wait_until("ジョブの結果") { rows.values.all? { |r| r[:queued].zero? || mails(r[:account]) == 1 || failures.key?(r[:id]) } }
    VERSIONS.each do |version|
      use(version)
      account, id, early, watch = member("#{version}-race"), nil, nil, nil
      # コミットの前にジョブをエンキューしていたら、ワーカーが実行するのを待ってからコミットする。
      waits = lambda do
        next unless watch.log.include?("enqueue")
        id = Reservation.maximum(:id)
        Worker.wait_until("ワーカーの失敗") { failures.key?(id) }
        early = failures[id]
      end
      watch = Watch.new(before_commit: waits)
      watch.around { id = apply(account).id }
      Worker.wait_until("ジョブの結果") { early || mails(account) == 1 }
      retried = nil
      if early
        Sidekiq::RetrySet.new.find { |j| j["args"][0]["arguments"][0] == id }.retry
        Worker.wait_until("2回目の実行") { mails(account) == 1 }
        retried = mails(account)
      end
      log = watch.log
      log = log.flat_map { |l| l == "commit" ? %w[worker commit] : [l] } if early
      rows[[version, "race"]] = {account:, id:, log:, queued: 1, early:, retried:}
    end
    VERSIONS.product(%w[late race rollback]).each do |key|
      row = rows.fetch(key)
      data[:timings] << {version: key[0], event: key[1], log: row[:log], queued: row[:queued], error: row[:early] || failures[row[:id]],
                         retried: row[:retried], reservations: Reservation.where(account: row[:account]).count, mails: mails(row[:account])}
    end
    seen = data[:timings].to_h { |t| [[t[:version], t[:event]], t.values_at(:queued, :reservations, :mails, :error)] }
    missing = "ActiveRecord::RecordNotFound"
    expect(seen).to eq(
      %w[inside late] => [1, 1, 1, nil], %w[inside race] => [1, 1, 1, missing], %w[inside rollback] => [1, 0, 0, missing],
      %w[after late] => [1, 1, 1, nil], %w[after race] => [1, 1, 1, nil], %w[after rollback] => [1, 0, 0, missing],
      %w[deferred late] => [1, 1, 1, nil], %w[deferred race] => [1, 1, 1, nil], %w[deferred rollback] => [0, 0, 0, nil]
    )
  ensure
    worker&.stop
  end

  it "予約の受付処理とワーカーを、途中で終了する" do
    rows = {}
    %w[inside deferred].product(%w[before_commit after_commit]).each do |version, stop|
      use(version)
      account = member("#{version}-#{stop}")
      before = jobs
      stopped = killed(stop.to_sym => nil) { apply(account) }
      # コミットの後にエンキューする書き方では、COMMITが終わってからエンキューするまでの間に終了する。
      expect(stopped).to be(true)
      rows[[version, stop]] = {account:, queued: (jobs - before).size}
    end
    Worker.new(WORKER, smtp_port: SMTP.port).drain
    %w[inside deferred].each do |version|
      use(version)
      # ジョブを取り出した直後に強制終了する。
      account = member("#{version}-fetched")
      worker = Worker.new(WORKER, smtp_port: SMTP.port, env: {"STOP" => "1"})
      apply(account)
      Worker.wait_until("ワーカーの強制終了") { worker.exited? }
      worker.stop
      rows[[version, "fetched"]] = {account:, queued: 1, left: jobs.size}
      # SMTPサーバーが受け付け、レスポンスを返す前に停止する。待つ時間の上限を過ぎたジョブはキューに戻る。
      # ジョブを実行していないスレッドは最長2秒キューを待つので、それより長い時間を上限にする。
      account = member("#{version}-replied")
      SMTP.hold = 8
      apply(account)
      worker = Worker.new(WORKER, smtp_port: SMTP.port, timeout: 4)
      Worker.wait_until("1通目") { mails(account) == 1 }
      worker.stop
      rows[[version, "replied"]] = {account:, queued: 1, left: jobs.size}
      SMTP.hold = 0
      Worker.new(WORKER, smtp_port: SMTP.port).drain
    end
    %w[inside deferred].product(%w[before_commit after_commit fetched replied]).each do |version, stop|
      row = rows.fetch([version, stop])
      data[:stops] << {version:, stop:, reservations: Reservation.where(account: row[:account]).count, queued: row[:queued],
                       left: row[:left] || row[:queued], mails: mails(row[:account])}
    end
    seen = data[:stops].to_h { |s| [[s[:version], s[:stop]], s.values_at(:reservations, :queued, :left, :mails)] }
    expect(seen).to eq(
      %w[inside before_commit] => [0, 1, 1, 0], %w[inside after_commit] => [1, 1, 1, 1],
      %w[inside fetched] => [1, 1, 0, 0], %w[inside replied] => [1, 1, 1, 2],
      %w[deferred before_commit] => [0, 0, 0, 0], %w[deferred after_commit] => [1, 0, 0, 0],
      %w[deferred fetched] => [1, 1, 0, 0], %w[deferred replied] => [1, 1, 1, 2]
    )
  end

  it "メッセージを保存し、途中で終了してからもう一度実行する" do
    use("deferred")
    use("saved")
    %w[send_first claim_first].product(%w[before_commit after_commit before_deliver after_deliver together]).each do |way, stop|
      use(way)
      OutboundMessage.delete_all
      SMTP.reset
      account = member("#{way}-#{stop}")
      if stop.end_with?("commit")
        expect(killed(stop.to_sym => nil) { apply(account) }).to be(true)
      else
        apply(account)
        expect(killed(stop.to_sym => nil) { DispatchMessagesJob.perform_now }).to be(true) if stop != "together"
      end
      if stop == "together"
        SMTP.delay = 2
        2.times.map { Thread.new { killed { DispatchMessagesJob.perform_now } } }.each(&:join)
        SMTP.delay = 0
      end
      state = -> { {messages: OutboundMessage.pluck(:state, :attempts), mails: mails(account)} }
      stopped = state.call
      killed { DispatchMessagesJob.perform_now }
      data[:outbox] << {way:, stop:, reservations: Reservation.where(account:).count, stopped:, finished: state.call}
    end
    seen = data[:outbox].to_h { |o| [[o[:way], o[:stop]], [o[:finished][:messages], o[:finished][:mails]]] }
    expect(seen).to eq(
      %w[send_first before_commit] => [[], 0], %w[send_first after_commit] => [[["sent", 1]], 1],
      %w[send_first before_deliver] => [[["sent", 1]], 1], %w[send_first after_deliver] => [[["sent", 1]], 2],
      %w[send_first together] => [[["sent", 1]], 2],
      %w[claim_first before_commit] => [[], 0], %w[claim_first after_commit] => [[["sent", 1]], 1],
      %w[claim_first before_deliver] => [[["unknown", 1]], 0], %w[claim_first after_deliver] => [[["unknown", 1]], 1],
      %w[claim_first together] => [[["sent", 1]], 1]
    )
    data[:missing] = Reservation.confirmed.where.missing(:outbound_messages).to_sql.delete("`")
  end

  after(:all) do
    text = JSON.pretty_generate(data) + "\n"
    raise "実行記録にホスト名が残っています" if text.include?(Socket.gethostname)
    File.write(File.join(__dir__, "records.json"), text)
  end
end
