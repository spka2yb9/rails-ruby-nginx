# frozen_string_literal: true

require "open3"
require_relative "../notices/setup"
require_relative "../notices/worker"
require_relative "jobs"

PEOPLE = 600
SECONDS = 0.2 # SMTPサーバーが1通を受け付けるまでの秒数
SMTP = SmtpServer.new(delay: SECONDS)
WORKER = File.join(__dir__, "worker.rb")
MOVE = File.read(File.join(__dir__, "move.rb"))
LOOK = File.read(File.join(__dir__, "look.rb")).lines.grep(/^queue/)
BOOKERS = {1 => "伊藤", 2 => "青木 葵", 3 => "森"}.freeze
ORDER = %w[mailers default].freeze

CASES = {
  "same" => {queue: "mailers", workers: [[ORDER, 5]]},
  "threads" => {queue: "mailers", workers: [[ORDER, 10]]},
  "limited" => {queue: "mailers", workers: [[ORDER, 10]], rate: 30},
  "moved" => {queue: "mailers", workers: [[ORDER, 5]], move: true},
  "split" => {queue: "bulk", workers: [[[*ORDER, "bulk"], 5]]},
  "batch" => {queue: "bulk", workers: [[[*ORDER, "bulk"], 5]], batch: PEOPLE / 5},
  "apart" => {queue: "bulk", workers: [[ORDER, 5], [%w[bulk], 5]], batch: PEOPLE / 5}
}.freeze

data = {ruby: RUBY_VERSION, rails: Rails.version, sidekiq: Sidekiq::VERSION, redis: Sidekiq.redis { |r| r.info["redis_version"] },
        mysql: ActiveRecord::Base.lease_connection.select_value("SELECT VERSION()"), people: PEOPLE, seconds: SECONDS, cases: []}

RSpec.describe "お知らせのジョブがたまる", order: :defined do
  before do
    prepare_booking
    Account.insert_all!((101..100 + PEOPLE).map { |id| {id:, email: "member#{id}@example.test", password_digest: PASSWORD_DIGEST} })
    Sidekiq.redis(&:flushall)
    SMTP.reset
  end

  def clock = Process.clock_gettime(Process::CLOCK_MONOTONIC)

  def announce(queue: "mailers", batch: nil)
    ids = (101..100 + PEOPLE).to_a
    jobs = batch ? ids.each_slice(batch).map { |part| NewsBatchJob.new(part, 7) } : ids.map { |id| NewsJob.new(id, 7) }
    ActiveJob.perform_all_later(jobs.map { |job| job.set(queue:) })
  end

  def book
    BOOKERS.each do |id, name|
      reservation = BookingIntake.call(event: Event.find(7), account: Account.find(id), name:, source: "web")
      ConfirmationJob.perform_later(reservation.id)
    end
  end

  CASES.each do |key, c|
    it "#{key}　確認メールが届くまでの時間を調べる" do
      SMTP.rate = c[:rate]
      workers = c[:workers].map { |queues, threads| Worker.new(WORKER, smtp_port: SMTP.port, queues:, threads:) }
      started = clock
      announce(**c.slice(:queue, :batch))
      book
      extra = {}
      if c[:move]
        sleep 2
        workers << Worker.new(WORKER, smtp_port: SMTP.port, queues: %w[urgent], threads: 3)
        extra[:look] = LOOK.drop(1).map { |line| eval(LOOK.first + line) }
        extra[:moved] = eval(MOVE)
        extra[:moved_at] = (clock - started).round(1)
      end
      Worker.wait_until("すべてのメール", limit: 240) { SMTP.inbox.size >= PEOPLE + BOOKERS.size }
      sleep 1
      confirms, news = SMTP.inbox.partition { |m| Mail.new(m.data).subject.include?("予約を受け付けました") }
      at = ->(mails) { mails.map { |m| (m.at - started).round(1) }.sort }
      # Sidekiqのログに出力された、NewsJob 1件の秒数の中央値
      elapsed = workers.first.log.scan(/class=NewsJob .*elapsed=([\d.]+) INFO: done/).flatten.map(&:to_f).sort
      data[:cases] << {key:, confirmed: at.(confirms), news: {first: at.(news).first, last: at.(news).last, count: news.size},
                       rejected: SMTP.talk.count { |who, text| who == "server" && text&.start_with?("454") },
                       elapsed: elapsed[elapsed.size / 2], **extra}
      puts data[:cases].last
      expect([confirms.size, news.size]).to eq([BOOKERS.size, PEOPLE])
    ensure
      SMTP.rate = nil
      workers&.each(&:stop)
    end
  end

  it "たまったジョブを数える時間と、Redisのメモリの使用量を調べる" do
    300.times { |n| ActiveJob.perform_all_later((1..1000).map { |i| NewsJob.new(n * 1000 + i, 7) }) }
    bytes = Sidekiq.redis { |r| r.call("MEMORY", "USAGE", "queue:mailers", "SAMPLES", "0") }
    started = clock
    all = Sidekiq::Queue.new("mailers").map(&:display_class).tally
    data[:memory] = {jobs: all.values.sum, megabytes: (bytes / 1e6).round, all_seconds: (clock - started).round(1)}
    expect(all).to eq("NewsJob" => 300_000)
  end

  after(:all) do
    text = JSON.pretty_generate(data) + "\n"
    raise "実行記録にホスト名が残っています" if text.include?(Socket.gethostname)
    File.write(File.join(__dir__, "records.json"), text)
  end
end
