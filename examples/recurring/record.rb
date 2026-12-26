# frozen_string_literal: true

# 第59章。sidekiq-cron と Solid Queue の定期実行を、2つのプロセスで動かした場合と、予定の時刻に止まっていた場合で比べる。
# 時刻は8月20日の夜に固定し、gemの判定とエンキューのコードをそのまま呼び出す。サーバーのタイムゾーンはUTCにする（record.sh）。
require "rails"
require "active_record/railtie"
require "active_job/railtie"
require "sidekiq"
require "sidekiq/api"
require "sidekiq-cron"
require "solid_queue"
require "active_support/testing/time_helpers"
include ActiveSupport::Testing::TimeHelpers

ENV["DATABASE_URL"] = "mysql2://recorder:#{ENV.fetch('LAB_PASSWORD')}@127.0.0.1:#{Integer(ENV.fetch('LAB_PORT'))}/rails_lab_recording"
class RecurringApp < Rails::Application
  config.root = __dir__
  config.load_defaults 8.1
  config.eager_load = false
  config.time_zone = "Tokyo"
  config.active_job.queue_adapter = :sidekiq
  config.logger = Logger.new(IO::NULL)
  config.secret_key_base = "recording"
end
RecurringApp.initialize!
Sidekiq.logger.level = Logger::FATAL
SolidQueue.on_thread_error = ->(error) { abort error.full_message }
ActiveRecord::Schema.verbose = false
load Gem.loaded_specs["solid_queue"].full_gem_path + "/lib/generators/solid_queue/install/templates/db/queue_schema.rb"

class PrepareRemindersJob < ActiveJob::Base
  def perform = nil
end

JST = ActiveSupport::TimeZone["Tokyo"]
at = ->(hour, min, sec = 0) { JST.local(2027, 8, 20, hour, min, sec) }
clock = ->(time) { time.in_time_zone("Tokyo").strftime("%-H:%M") }
FIRST, LAST = at.(18, 50), at.(20, 0)
SCHEDULES = {"once" => "0 19 * * * Asia/Tokyo", "often" => "*/15 19-22 * * * Asia/Tokyo"}.freeze
# 停止した時刻と、再び起動した時刻。nil は止まっていない。
STOPS = {"running" => nil, "short" => [at.(18, 59, 50), at.(19, 0, 30)], "long" => [at.(18, 59, 50), at.(19, 5)]}.freeze

def check(what, got, want)
  got == want or raise "#{what}が予想と違います\n　結果 #{got.inspect}\n　予想 #{want.inspect}"
end

# 2つのプロセスで同時に実行し、それぞれの結果を返す。
def both
  pairs = Array.new(2) do
    reader, writer = IO.pipe
    [fork { writer.puts(JSON.generate([yield])); exit!(0) }, reader, writer]
  end
  pairs.map { |pid, reader, writer| writer.close; Process.wait(pid); JSON.parse(reader.read).first }
end

# sidekiq-cron。予定をRedisに登録し、2つのプロセスが30秒ごとに確認する。
# 起動してから最初の確認までは10〜15秒ある（sidekiq/scheduled.rb の initial_wait）。ここでは11秒と14秒にする。
def load_schedule(schedule)
  Sidekiq.redis(&:flushdb)
  file = YAML.load_file("#{__dir__}/config/schedule.yml")
  file["prepare_reminders"]["cron"] = schedule
  Sidekiq::Cron::Job.load_from_hash!(file, source: "schedule")
end

def look(now) = travel_to(now) { Sidekiq::Cron::Job.all("*").each { |job| job.test_and_enqueue_for_time!(now.utc) } }
enqueued = -> { Sidekiq::Queue.new("default").size }
sidekiq_cron = SCHEDULES.transform_values do |schedule|
  STOPS.transform_values do |stop|
    travel_to(FIRST) { load_schedule(schedule) }
    spans = stop ? [[FIRST, stop.first], [stop.last, LAST]] : [[FIRST, LAST]]
    looks = spans.product([11, 14]).flat_map { |(from, to), wait| ((from + wait).to_i...to.to_i).step(30).to_a }
    looks.sort.uniq.flat_map do |second|
      before = enqueued.()
      look(Time.at(second))
      Array.new(enqueued.() - before) { clock.(Time.at(second)) }
    end
  end
end
travel_to(FIRST) { load_schedule(SCHEDULES["once"]) }
both { look(at.(19, 0, 5)) && nil }
sidekiq_both = enqueued.()
# 予定にタイムゾーンを書かなかった場合。
travel_to(FIRST)
sidekiq_zone = SCHEDULES["once"].then { |zoned| [zoned.delete_suffix(" Asia/Tokyo"), zoned] }.to_h do |cron|
  job = Sidekiq::Cron::Job.new(name: "zone", cron:, class: "PrepareRemindersJob")
  [cron, clock.(job.last_time(Time.now.utc))]
end
travel_back

# Solid Queue。スケジューラーは起動したときに次の予定を計算し、その時刻まで待つ。
ActiveJob::Base.queue_adapter = :solid_queue
task = ->(schedule) { SolidQueue::RecurringTask.from_configuration("prepare_reminders", class: "PrepareRemindersJob", schedule:) }
solid_queue = SCHEDULES.transform_values do |schedule|
  STOPS.transform_values do |stop|
    recurring = task.(schedule)
    times = stop ? [] : [travel_to(FIRST) { recurring.next_time }]
    times << travel_to(stop.last) { recurring.next_time } if stop
    times << recurring.next_time_after(times.last) while times.last < LAST
    times.select { _1 < LAST }.map(&clock)
  end
end
solid_zone = ["0 19 * * *", SCHEDULES["once"]].to_h { |cron| [cron, travel_to(FIRST) { clock.(task.(cron).next_time) }] }
# 予定の1秒前に、2つのプロセスでスケジューラーを起動する。
seen = both do
  travel_to(at.(18, 59, 59))
  SolidQueue::Scheduler::RecurringSchedule.new([task.(SCHEDULES["once"])]).schedule_tasks
  sleep 3
  SolidQueue::RecurringExecution.count
end
solid_both = SolidQueue::Job.where(class_name: "PrepareRemindersJob").count
run_at = SolidQueue::RecurringExecution.pluck(:run_at).map(&clock)

# crontabの5つの欄の例。8月20日12時から数えて、次に実行する2回の日時を調べる。
examples = ["0 19 * * *", "*/15 19-22 * * *", "0 9 * * 1", "30 8 1 * *"].to_h do |cron|
  parsed = Fugit.parse_cron("#{cron} Asia/Tokyo")
  first = parsed.next_time(at.(12, 0))
  [cron, [first, parsed.next_time(first)].map { _1.to_t.in_time_zone("Tokyo").strftime("%-m/%-d %-H:%M") }]
end

version = ->(gem) { Gem.loaded_specs[gem].version.to_s }
data = {sidekiq_cron: version.("sidekiq-cron"), solid_queue: version.("solid_queue"), sidekiq: version.("sidekiq"), rails: Rails.version,
        grace: Sidekiq::Cron.configuration.reschedule_grace_period, poll: Sidekiq::Cron.configuration.cron_poll_interval,
        runs: {"sidekiq-cron" => sidekiq_cron, "solid_queue" => solid_queue},
        both: {"sidekiq-cron" => sidekiq_both, "solid_queue" => solid_both},
        zones: {"sidekiq-cron" => sidekiq_zone, "solid_queue" => solid_zone}, examples:}
puts JSON.pretty_generate(data), seen.inspect, run_at.inspect
quarters = %w[19:00 19:15 19:30 19:45]
check("sidekiq-cron の実行", sidekiq_cron, {"once" => {"running" => ["19:00"], "short" => ["19:00"], "long" => []},
                                          "often" => {"running" => quarters, "short" => quarters, "long" => quarters.drop(1)}})
check("Solid Queue の実行", solid_queue, {"once" => {"running" => ["19:00"], "short" => [], "long" => []},
                                         "often" => {"running" => quarters, "short" => quarters.drop(1), "long" => quarters.drop(1)}})
check("2つのプロセス", [sidekiq_both, solid_both, run_at], [1, 1, ["19:00"]])
check("タイムゾーン", [sidekiq_zone.values, solid_zone.values], [["4:00", "19:00"], ["19:00", "19:00"]])
File.write("#{__dir__}/records.json", JSON.pretty_generate(data) + "\n")
