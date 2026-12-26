# frozen_string_literal: true

# 第82章。ジョブが残っているRedisから新しいRedisへ移す3つの方法を、本物のSidekiqのプロセスで比べる。
# 前のRedisには、待っているジョブ3件、時刻を指定したジョブ2件、リトライを待つジョブ1件を入れる。定期実行は10秒ごとに入れ、同じ時刻に実行された回数を数える。
require "tmpdir"
require_relative "app"
require "sidekiq/api"
Sidekiq.logger.level = Logger::FATAL

LOADED = {"waiting" => 3, "scheduled" => 2, "retry" => 1}.freeze
# 方法ごとに動かすSidekiq。値は CRON_POLL_INTERVAL で、0なら定期実行を始めない
WAYS = {"swap" => {"new" => 1}, "both" => {"old" => 1, "new" => 1}, "ordered" => {"old" => 0, "new" => 1}}.freeze

def check(what, got, want) = got == want || raise("#{what}が予想と違います　結果 #{got.inspect}　予想 #{want.inspect}")
def url(which, number) = "#{ENV.fetch("#{which.upcase}_REDIS")}/#{number}"
def on(url, &) = Sidekiq::Client.via(Sidekiq::RedisConnection.create(url:), &)
def counts(url) = on(url) { eval(File.read("#{__dir__}/count.rb")) } # rubocop:disable Security/Eval
def start(url, executed, cron, *queues)
  spawn({"REDIS_URL" => url, "EXECUTED" => executed, "CRON_POLL_INTERVAL" => cron.to_s}, "bundle", "exec", "sidekiq", "-c", "5", *queues, "-r", "#{__dir__}/app.rb", %i[out err] => "#{executed}.log")
end
def stop(pids) = pids.each { |pid| Process.kill("TERM", pid) }.each { |pid| Process.wait(pid) }
def until_true(what) = 100.times { yield ? (return) : sleep(0.2) } && raise("#{what}のを待てませんでした")

def try(way, number, dir)
  executed = "#{dir}/#{way}"
  old, new = %w[old new].map { |which| url(which, number) }
  # 1回失敗させて、リトライを待つジョブを作る
  pid = start(old, executed, 0)
  on(old) { RecordJob.perform_async("retry") }
  until_true("ジョブが失敗する") { counts(old)[2] == 1 }
  stop([pid])
  on(old) do
    LOADED["waiting"].times { RecordJob.perform_async("waiting") }
    LOADED["scheduled"].times { RecordJob.perform_in(15, "scheduled") }
  end
  check("移す前の件数", counts(old), [*LOADED.values, 0])

  pids = WAYS.fetch(way).map { |which, cron| start(url(which, number), executed, cron) }
  sleep 4
  began = Time.now.to_f
  on(new) { RecordJob.perform_async("new") }
  sleep 30
  left = counts(old)
  finished = Time.now.to_f
  stop(pids)
  runs = File.exist?(executed) ? File.readlines(executed).map { |line| JSON.parse(line) } : []
  # 始めと終わりの途中の時刻は数えない
  times = runs.filter_map { |kind, at| (at / 10).floor if kind == "cron" }.tally.select { |at, _| at * 10 > began && (at + 1) * 10 < finished }
  raise "定期実行が2回以上の時刻で記録できませんでした" if times.size < 2
  {left: LOADED.keys.zip(left).to_h, executed: [*LOADED.keys, "new"].to_h { |kind| [kind, runs.count { |k, _| k == kind }] }, cron: times.values.uniq.sort}
end

# クラスターモードのRedisでは、2つのキューからジョブを取り出そうとするとエラーになる
def try_cluster(dir)
  url = "#{ENV.fetch("CLUSTER_REDIS")}/0"
  on(url) { RecordJob.perform_async("new") }
  pid = start(url, "#{dir}/cluster", 0, "-q", "default", "-q", "mailers")
  until_true("取り出しに失敗する") { File.read("#{dir}/cluster.log").include?("Error fetching job") }
  sleep 2
  {left: counts(url).first, error: File.read("#{dir}/cluster.log")[/Error fetching job: .*$/]}
ensure
  stop([pid]) if pid
end

cluster = nil
results = Dir.mktmpdir do |dir|
  cluster = try_cluster(dir)
  WAYS.keys.each_with_index.map { |way, number| Thread.new { [way, try(way, number, dir)] } }.to_h(&:value)
end
none = LOADED.transform_values { 0 }
check("swap", results["swap"], {left: LOADED, executed: {**none, "new" => 1}, cron: [1]})
check("both", results["both"], {left: none, executed: {**LOADED, "new" => 1}, cron: [2]})
check("ordered", results["ordered"], {left: none, executed: {**LOADED, "new" => 1}, cron: [1]})
check("クラスターモードで残ったジョブ", cluster[:left], 1)
versions = %w[sidekiq sidekiq-cron].to_h { |name| [name, Gem.loaded_specs[name].version.to_s] }
File.write("#{__dir__}/records.json", JSON.pretty_generate(versions:, loaded: LOADED, ways: results, cluster:) + "\n")
