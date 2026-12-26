# frozen_string_literal: true

# 第59章。予約したときに前日19時のジョブを入れておく方法と、定期実行で対象を探す方法を比べる。
# 日時を8月1日から28日まで進め、時刻を過ぎたジョブをキューに移すSidekiqの処理と、sidekiq-cronの判定をそのまま呼び出す。
require_relative "../reminders/boot"
require "sidekiq/api"
require "sidekiq/capsule"
require "sidekiq/scheduled"
require "sidekiq-cron"
load File.join(__dir__, "ways/checked.rb")

Sidekiq.logger.level = Logger::FATAL
ActiveJob::Base.queue_adapter = :sidekiq
ActionMailer::Base.delivery_method = :test
INBOX = ActionMailer::Base.deliveries
# 配信サービスの代わりに、同じ内容のメールを手元に残す。
DeliveryService.define_singleton_method(:post) do |message, key:|
  DeliveryService::MAILS.fetch(message.kind).call(message.reservation).deliver_now
  Struct.new(:code, :body).new("201", JSON.generate(id: key))
end

def at(day, hour, min = 0, sec = 0) = JST.local(2027, 8, day, hour, min, sec)

# Sidekiqを起動したときと同じように、ファイルに書いた予定をRedisに登録する。
def start
  file = YAML.load_file("#{__dir__}/../recurring/config/schedule.yml")
  file["prepare_reminders"]["cron"] = "*/15 19-22 * * * Asia/Tokyo"
  Sidekiq::Cron::Job.load_from_hash!(file, source: "schedule")
end

MAIL = File.read("#{__dir__}/ways/mail.rb")
WAYS = {
  "mail" => ->(reservation) { eval(MAIL, binding) }, # 教材に載せるコードを、そのまま実行する
  "checked" => ->(reservation) { ReminderJob.schedule(reservation) },
  "scan" => ->(_) { start }
}.freeze
CHANGES = {
  "none" => ->(_) {},
  "cancelled" => ->(reservation) { reservation.update!(status: "cancelled") },
  "later" => ->(reservation) { reservation.event.update!(starts_at: at(28, 19)) },
  "earlier" => ->(reservation) { reservation.event.update!(starts_at: at(14, 19)) },
  "lost" => ->(_) { Sidekiq.redis(&:flushdb) }
}.freeze

# 時刻を過ぎたジョブと予定をキューに移し、キューのジョブを順に実行する。
def work
  Sidekiq::Scheduled::Enq.new(Sidekiq.default_configuration.default_capsule).enqueue_jobs
  Sidekiq::Cron::Job.all("*").each { |job| job.test_and_enqueue_for_time!(Time.now.utc) }
  Sidekiq::Queue.new("default").each do |job|
    job.delete
    ActiveJob::QueueAdapters::SidekiqAdapter::JobWrapper.new.perform(*job.args)
  end
  DispatchMessagesJob.perform_now
end

# 8月1日に予約し、10日に変更する。毎晩19時と19時15分に実行し、伊藤さんにメールが届いた日時を返す。
def run(way, change, restart: true)
  reset
  INBOX.clear
  Sidekiq.redis(&:flushdb)
  reservation = Reservation.find(1)
  travel_to(at(1, 12)) { WAYS.fetch(way).call(reservation) }
  waiting = Sidekiq::ScheduledSet.new.map { |job| {at: job.at.in_time_zone("Tokyo").strftime("%-m/%-d %-H:%M"), job: job.display_class} }
  got = []
  (1..28).each do |day|
    travel_to(at(day, 12)) { CHANGES.fetch(change).call(reservation); start if restart && way == "scan" } if day == 10
    [0, 15].each do |min|
      travel_to(at(day, 19, min, 11)) { work }
      INBOX.select { |mail| mail.to == ["ito@example.test"] }.each { |mail| got << {day:, time: "19:#{min.to_s.rjust(2, "0")}", subject: mail.subject} }
      INBOX.clear
    end
  end
  {way:, change:, event: reservation.event.reload.starts_at.day, waiting:, mails: got}
end

runs = WAYS.keys.product(CHANGES.keys).map { |way, change| run(way, change) }
data = {sidekiq: Sidekiq::VERSION, rails: Rails.version, poll: Sidekiq.default_configuration[:average_scheduled_poll_interval],
        runs:, not_restarted: run("scan", "lost", restart: false)[:mails]}
puts JSON.pretty_generate(data)
days = ->(way) { runs.select { _1[:way] == way }.to_h { [_1[:change], _1[:mails].map { |m| m[:day] }] } }
check("メールのジョブ", days.("mail"), {"none" => [20], "cancelled" => [20], "later" => [20], "earlier" => [20], "lost" => []})
check("確認するジョブ", days.("checked"), {"none" => [20], "cancelled" => [], "later" => [27], "earlier" => [], "lost" => []})
check("定期実行", days.("scan"), {"none" => [20], "cancelled" => [], "later" => [27], "earlier" => [13], "lost" => [20]})
check("Sidekiqを起動し直さない場合", data[:not_restarted], [])
save(__dir__, data)
